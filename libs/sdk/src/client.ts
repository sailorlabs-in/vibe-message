import type {
  InitOptions,
  RegisterDeviceOptions,
  PushSubscription,
  MessageCallback,
  SilentMessageCallback,
  NotificationClickCallback,
  NotificationClickEvent,
  NotificationPayload,
  ServiceWorkerMessage,
  PermissionState,
  ToastOptions,
  DevicePropertyValue,
  InboxPage,
  InboxQuery,
  InboxWidgetOptions,
  InstallGuideOptions,
  InstallState,
  PreferenceCenterOptions,
  SoftAskOptions,
  SoftAskResult,
  Unmount,
} from './types';
import { encryptPayload } from './utils/crypto';
import { VibeMessageError } from './utils/errors';
import {
  clearDeviceState,
  readDeviceState,
  writeDeviceState,
  type StoredDeviceState,
} from './utils/storage';
import { normalizeTopics, resolveMuteUntil, validateProperties } from './utils/validation';
import {
  getInstallState as uiGetInstallState,
  mountInbox as uiMountInbox,
  mountPreferenceCenter as uiMountPreferenceCenter,
  showForegroundToast as uiShowForegroundToast,
  showInstallGuide as uiShowInstallGuide,
  showSoftAsk as uiShowSoftAsk,
} from './ui';

const DEFAULT_BASE_URL = 'https://vibemessage.sailorlabs.in/api';

/** Which device(s) of the user a topic / property / mute call applies to. */
interface DeviceScopeOptions {
  /** Defaults to the user from `registerDevice` / `login` (remembered in localStorage). */
  externalUserId?: string;
  /** Apply to every active device of the user instead of only this browser. Default false. */
  allDevices?: boolean;
}

interface ApiBody<T> {
  success?: boolean;
  data?: T;
  message?: string;
  errorCode?: string;
}

/**
 * True when this environment can receive web push: a browser with service workers,
 * the Push API and the Notification API. Safe to call during server-side rendering (returns false).
 */
export function isSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function hasServiceWorker(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
}

/**
 * Browser client for Vibe Message web push. Create it with {@link initNotificationClient}.
 *
 * Constructing it is safe during server-side rendering; browser-only methods throw a clear
 * `Error` when push is not supported.
 */
export class NotificationClient {
  private baseUrl: string;
  private appId: string;
  private publicKey: string;
  private vapidPublicKey: string | null = null;
  private debugEnabled: boolean;
  private toastOptions: ToastOptions | null;
  /** In-memory copy of the stored device state, used when localStorage is unavailable. */
  private memoryState: StoredDeviceState | null = null;

  // Listeners. `on*Message` keep 1.1 semantics (one callback, a new one replaces it);
  // `addMessageListener` and `onNotificationClick` allow any number of listeners.
  private primaryMessage: MessageCallback<any> | null = null;
  private primaryBackgroundMessage: MessageCallback<any> | null = null;
  private primarySilentMessage: SilentMessageCallback | null = null;
  private messageListeners = new Set<MessageCallback<any>>();
  private backgroundMessageListeners = new Set<MessageCallback<any>>();
  private silentMessageListeners = new Set<SilentMessageCallback>();
  private clickListeners = new Set<NotificationClickCallback<any>>();
  private swMessageHandler: ((event: MessageEvent) => void) | null = null;

  constructor(options: InitOptions) {
    this.baseUrl = (options.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.appId = options.appId;
    this.publicKey = options.publicKey;
    this.debugEnabled = options.debug === true;
    this.toastOptions = options.foregroundToasts
      ? typeof options.foregroundToasts === 'object'
        ? options.foregroundToasts
        : {}
      : null;

    this.log('init', { appId: this.appId, baseUrl: this.baseUrl, supported: isSupported() });

    // Set up service worker message listener (no-op outside the browser)
    this.setupMessageListener();

    if (options.autoSync !== false && isSupported()) {
      // Deferred so construction never blocks or throws.
      setTimeout(() => {
        this.syncSubscription().catch((error) => this.log('auto sync failed', error));
      }, 0);
    }
  }

  // ─── Support and permission ────────────────────────────────────────────────

  /**
   * True when this environment can receive web push (service workers, Push API and
   * Notification API). Returns false during server-side rendering.
   */
  static isSupported(): boolean {
    return isSupported();
  }

  /**
   * Current notification permission: `'granted'`, `'denied'`, `'default'` (not asked yet)
   * or `'unsupported'` when this browser cannot receive push.
   */
  getPermissionState(): PermissionState {
    if (!isSupported()) {
      return 'unsupported';
    }
    return Notification.permission as PermissionState;
  }

  /**
   * Ask the browser for notification permission (only prompts when it is still `'default'`).
   * Does not register the device; call {@link registerDevice} or {@link login} for that.
   * Call it from a user gesture (click), as browsers block prompts otherwise.
   */
  async requestPermission(): Promise<PermissionState> {
    if (!isSupported()) {
      return 'unsupported';
    }
    if (Notification.permission !== 'default') {
      return Notification.permission as PermissionState;
    }
    const permission = await window.Notification.requestPermission();
    this.log('permission', permission);
    return permission as PermissionState;
  }

  // ─── Messages from the service worker ─────────────────────────────────────

  /**
   * Set up listener for messages from service worker
   */
  private setupMessageListener(): void {
    if (!hasServiceWorker()) {
      return;
    }

    this.swMessageHandler = (event: MessageEvent) => {
      const message = event.data as ServiceWorkerMessage | undefined;
      if (!message || typeof message !== 'object') {
        return;
      }

      switch (message.type) {
        case 'FOREGROUND_MESSAGE':
          this.log('foreground message', message.payload);
          this.emit(this.messageListeners, message.payload, this.primaryMessage);
          if (this.toastOptions && message.payload && !message.payload.silent) {
            const payload = message.payload;
            uiShowForegroundToast(payload, this.toastOptions, () => this.handleToastClick(payload));
          }
          break;
        case 'BACKGROUND_MESSAGE':
          this.log('background message', message.payload);
          this.emit(
            this.backgroundMessageListeners,
            message.payload,
            this.primaryBackgroundMessage
          );
          break;
        case 'SILENT_MESSAGE':
          this.log('silent message', message.data);
          this.emit(this.silentMessageListeners, message.data, this.primarySilentMessage);
          break;
        case 'NOTIFICATION_CLICK': {
          // 1.2 service workers send `{ type, event }`; accept flat fields too.
          const raw = message as any;
          const clickEvent: NotificationClickEvent = raw.event || {
            action: raw.action,
            url: raw.url,
            payload: raw.payload,
            notificationLogId: raw.notificationLogId,
          };
          this.log('notification click', clickEvent);
          this.emit(this.clickListeners, clickEvent);
          break;
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', this.swMessageHandler);
  }

  private emit<T>(
    listeners: Set<(value: T) => void>,
    value: T,
    primary?: ((value: T) => void) | null
  ): void {
    const all = primary ? [primary, ...listeners] : [...listeners];
    all.forEach((listener) => {
      try {
        listener(value);
      } catch (error) {
        console.error('[vibe-message] listener threw', error);
      }
    });
  }

  private addListener<T>(set: Set<T>, callback: T): () => void {
    set.add(callback);
    return () => {
      set.delete(callback);
    };
  }

  /** In-page toast clicked: report the click, notify listeners and open `click_action`. */
  private handleToastClick(payload: NotificationPayload): void {
    if (typeof window === 'undefined') {
      return;
    }
    let url = window.location.href;
    try {
      url = new URL(payload.click_action || window.location.href, window.location.href).href;
    } catch {
      // Keep the current page.
    }

    if (payload.notificationLogId) {
      fetch(`${this.baseUrl}/sdk/track-event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ logId: payload.notificationLogId, event: 'CLICKED' }),
        keepalive: true,
      }).catch((error) => this.log('track click failed', error));
    }

    this.emit(this.clickListeners, { url, payload, notificationLogId: payload.notificationLogId });

    if (payload.click_action) {
      try {
        if (new URL(url).origin === window.location.origin) {
          window.location.assign(url);
        } else {
          window.open(url, '_blank', 'noopener');
        }
      } catch {
        // Invalid URL: stay on the page.
      }
    }
  }

  /**
   * Run `callback` for every push that arrives while the page is visible.
   * The browser does not show a system notification in that case; use the
   * `foregroundToasts` option or render your own UI.
   * @returns A function that removes this listener.
   */
  onMessage<TData = Record<string, any>>(callback: MessageCallback<TData>): () => void {
    this.primaryMessage = callback;
    return () => {
      if (this.primaryMessage === callback) {
        this.primaryMessage = null;
      }
    };
  }

  /**
   * Run `callback` for pushes the service worker showed as a system notification while
   * the page was hidden (also posted when such a notification is clicked by 1.1 workers).
   * @returns A function that removes this listener.
   */
  onBackgroundMessage<TData = Record<string, any>>(callback: MessageCallback<TData>): () => void {
    this.primaryBackgroundMessage = callback;
    return () => {
      if (this.primaryBackgroundMessage === callback) {
        this.primaryBackgroundMessage = null;
      }
    };
  }

  /**
   * Run `callback` for silent (data-only) pushes, which never show a notification.
   * @returns A function that removes this listener.
   */
  onSilentMessage(callback: SilentMessageCallback): () => void {
    this.primarySilentMessage = callback;
    return () => {
      if (this.primarySilentMessage === callback) {
        this.primarySilentMessage = null;
      }
    };
  }

  /**
   * Add a listener without replacing the one set by `onMessage` / `onBackgroundMessage` /
   * `onSilentMessage` (those keep their 1.1 behaviour: calling them again replaces the
   * previous callback). Use this when several parts of your app need the same messages.
   * @returns A function that removes this listener.
   */
  addMessageListener(type: 'foreground', callback: MessageCallback<any>): () => void;
  addMessageListener(type: 'background', callback: MessageCallback<any>): () => void;
  addMessageListener(type: 'silent', callback: SilentMessageCallback): () => void;
  addMessageListener(
    type: 'foreground' | 'background' | 'silent',
    callback: MessageCallback<any> | SilentMessageCallback
  ): () => void {
    if (type === 'silent') {
      return this.addListener(this.silentMessageListeners, callback as SilentMessageCallback);
    }
    const set = type === 'background' ? this.backgroundMessageListeners : this.messageListeners;
    return this.addListener(set, callback as MessageCallback<any>);
  }

  /**
   * Run `callback` when the user clicks a notification or one of its action buttons
   * (needs the 1.2 service worker from `npx vibe-message init`), or an in-page toast.
   * `event.action` is the button id, or undefined for the notification body.
   * @returns A function that removes this listener.
   */
  onNotificationClick<TData = Record<string, any>>(
    callback: NotificationClickCallback<TData>
  ): () => void {
    return this.addListener(this.clickListeners, callback);
  }

  /** The public app id this client was created with. */
  getAppId(): string {
    return this.appId;
  }

  /**
   * Stop listening to the service worker and drop every callback. The device stays
   * registered; call this when you replace the client (the React provider does).
   */
  destroy(): void {
    if (this.swMessageHandler && hasServiceWorker()) {
      navigator.serviceWorker.removeEventListener('message', this.swMessageHandler);
    }
    this.swMessageHandler = null;
    this.primaryMessage = null;
    this.primaryBackgroundMessage = null;
    this.primarySilentMessage = null;
    this.messageListeners.clear();
    this.backgroundMessageListeners.clear();
    this.silentMessageListeners.clear();
    this.clickListeners.clear();
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private log(...args: unknown[]): void {
    if (this.debugEnabled) {
      console.debug('[vibe-message]', ...args);
    }
  }

  /** POST JSON to the gateway; throws a {@link VibeMessageError} unless `success` is true. */
  private async request<T = unknown>(
    path: string,
    body: unknown,
    fallbackMessage: string
  ): Promise<ApiBody<T>> {
    this.log('POST', path);
    const response = await fetch(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    let data: ApiBody<T> | null = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!data || !data.success) {
      const error = new VibeMessageError(
        (data && data.message) || `${fallbackMessage} (HTTP ${response.status})`,
        data ? data.errorCode : undefined,
        response.status
      );
      this.log('request failed', path, error.status, error.code, error.message);
      throw error;
    }
    return data;
  }

  /** POST a device-side call whose payload is encrypted with the public key. */
  private sdkRequest<T>(
    path: string,
    fields: Record<string, unknown>,
    fallbackMessage: string
  ): Promise<ApiBody<T>> {
    return this.request<T>(
      path,
      {
        appId: this.appId,
        payload: encryptPayload({ publicKey: this.publicKey, ...fields }, this.publicKey),
      },
      fallbackMessage
    );
  }

  private getStoredState(): StoredDeviceState | null {
    return readDeviceState(this.appId) || this.memoryState;
  }

  private saveState(state: StoredDeviceState): void {
    this.memoryState = state;
    writeDeviceState(this.appId, state);
  }

  private clearState(): void {
    this.memoryState = null;
    clearDeviceState(this.appId);
  }

  /** The push subscription of this browser, if any (null outside the browser). */
  private async getCurrentSubscription(): Promise<globalThis.PushSubscription | null> {
    if (!hasServiceWorker()) {
      return null;
    }
    const registrations = await navigator.serviceWorker.getRegistrations();
    for (const registration of registrations) {
      if (!registration.pushManager) {
        continue;
      }
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        return subscription;
      }
    }
    return null;
  }

  private toPlainSubscription(subscription: globalThis.PushSubscription): PushSubscription {
    const p256dhKey = subscription.getKey('p256dh');
    const authKey = subscription.getKey('auth');
    if (!p256dhKey || !authKey) {
      throw new Error('Push subscription is missing encryption keys');
    }
    return {
      endpoint: subscription.endpoint,
      keys: {
        p256dh: btoa(String.fromCharCode(...new Uint8Array(p256dhKey))),
        auth: btoa(String.fromCharCode(...new Uint8Array(authKey))),
      },
    };
  }

  private getTimezone(): string {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  }

  private async sendRegistration(
    externalUserId: string,
    subscription: PushSubscription
  ): Promise<void> {
    await this.sdkRequest(
      '/sdk/register-device',
      { externalUserId, subscription, timezone: this.getTimezone() },
      'Failed to register device'
    );
    this.saveState({ externalUserId, endpoint: subscription.endpoint });
    this.log('device registered', { externalUserId });
  }

  private async resolveUser(externalUserId: string | undefined, method: string): Promise<string> {
    const userId = externalUserId || this.getStoredState()?.externalUserId;
    if (!userId) {
      throw new Error(
        `${method}: no external user id. Call registerDevice() or login() first, or pass externalUserId.`
      );
    }
    return userId;
  }

  private async deviceScope(
    scope: DeviceScopeOptions | undefined,
    method: string
  ): Promise<{ externalUserId: string; endpoint?: string }> {
    const externalUserId = await this.resolveUser(scope?.externalUserId, method);
    if (scope?.allDevices) {
      return { externalUserId };
    }

    let endpoint: string | undefined;
    try {
      const subscription = await this.getCurrentSubscription();
      endpoint = subscription?.endpoint;
    } catch (error) {
      this.log('could not read the push subscription', error);
    }
    if (!endpoint) {
      const stored = this.getStoredState();
      if (stored && stored.externalUserId === externalUserId) {
        endpoint = stored.endpoint;
      }
    }
    return { externalUserId, endpoint };
  }

  /**
   * Get VAPID public key from server
   */
  private async getVapidPublicKey(): Promise<string> {
    if (this.vapidPublicKey) {
      return this.vapidPublicKey;
    }

    const response = await fetch(`${this.baseUrl}/sdk/vapid-public-key`);
    const data = await response.json();

    if (!data.success || !data.data?.publicKey) {
      throw new Error('Failed to get VAPID public key');
    }

    const publicKey: string = data.data.publicKey;
    this.vapidPublicKey = publicKey;
    return publicKey;
  }

  /**
   * Convert base64 string to Uint8Array for VAPID key
   */
  private urlBase64ToUint8Array(base64String: string): Uint8Array {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    // eslint-disable-next-line no-useless-escape
    const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  // ─── Registration ─────────────────────────────────────────────────────────

  /**
   * Ask for permission (if needed), register the service worker, subscribe to push and
   * register this browser as a device of `externalUserId`.
   *
   * The user id is remembered (localStorage `vibe-message:<appId>`) so topic, property,
   * mute and inbox calls do not need it again.
   * @throws When push is unsupported, permission is denied or the gateway rejects the call.
   */
  async registerDevice(options: RegisterDeviceOptions): Promise<void> {
    if (!hasServiceWorker()) {
      throw new Error('Service workers are not supported in this browser');
    }

    if (typeof window === 'undefined' || !('PushManager' in window)) {
      throw new Error('Push notifications are not supported in this browser');
    }

    // Check for Notification support before requesting permission
    if (!('Notification' in window)) {
      throw new Error('Push notifications are not supported in this browser');
    }

    if (!options || !options.externalUserId) {
      throw new Error('registerDevice: externalUserId is required');
    }

    // Only request permission if not already granted (avoids macOS double-prompt issues)
    if (Notification.permission !== 'granted') {
      this.log('requesting permission');
      const permission = await window.Notification.requestPermission();
      if (permission !== 'granted') {
        throw new Error('Notification permission denied');
      }
    }

    // Register service worker with retry for macOS stale-cache issues
    const swPath = options.serviceWorkerPath || '/push-sw.js';
    const swScope = options.serviceWorkerScope || '/';

    // Append baseUrl and appId to the SW query so the worker can call the gateway
    const separator = swPath.includes('?') ? '&' : '?';
    const swPathWithParams =
      swPath +
      `${separator}baseUrl=${encodeURIComponent(this.baseUrl)}` +
      `&appId=${encodeURIComponent(this.appId)}`;

    let registration: ServiceWorkerRegistration;
    try {
      this.log('registering service worker', swPathWithParams, swScope);
      // updateViaCache: 'none' forces the browser to bypass its HTTP cache for the SW script,
      // which fixes macOS Chrome's "unknown error occurred when fetching the script" issue
      registration = await navigator.serviceWorker.register(swPathWithParams, {
        scope: swScope,
        updateViaCache: 'none',
        type: 'classic',
      });
    } catch (swError: any) {
      // On macOS, a stale/corrupt cached SW can cause "An unknown error" —
      // clear all old registrations and retry once
      console.warn(
        'Service worker registration failed, clearing stale registrations and retrying...',
        swError
      );
      const existingRegistrations = await navigator.serviceWorker.getRegistrations();
      for (const reg of existingRegistrations) {
        await reg.unregister();
      }
      // Give the browser a moment to fully clean up before retrying
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Mac Chrome sometimes maintains a corrupted cache entry for the exact URL
      // that even updateViaCache: 'none' doesn't bypass. Append a cache-buster:
      const cacheBuster = `&t=${Date.now()}`;

      registration = await navigator.serviceWorker.register(swPathWithParams + cacheBuster, {
        scope: swScope,
        updateViaCache: 'none',
        type: 'classic',
      });
    }

    // Wait for the service worker to be active — macOS browsers often need this
    // before pushManager.subscribe() will work reliably
    if (registration.installing || registration.waiting) {
      await new Promise<void>((resolve) => {
        const sw = registration.installing || registration.waiting;
        if (!sw) {
          resolve();
          return;
        }
        if (sw.state === 'activated') {
          resolve();
          return;
        }
        sw.addEventListener('statechange', function listener() {
          if (sw.state === 'activated') {
            sw.removeEventListener('statechange', listener);
            resolve();
          }
        });
        // Safety timeout — don't hang forever
        setTimeout(resolve, 5000);
      });
    }

    // Get VAPID public key
    const vapidPublicKey = await this.getVapidPublicKey();

    // Subscribe to push notifications
    let subscription: globalThis.PushSubscription;
    try {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: this.urlBase64ToUint8Array(vapidPublicKey) as any,
      });
    } catch (error: any) {
      // If there's an existing subscription with a different key, unsubscribe and retry
      if (
        error.name === 'InvalidStateError' ||
        error.message?.includes('different application server key')
      ) {
        const existingSubscription = await registration.pushManager.getSubscription();
        if (existingSubscription) {
          await existingSubscription.unsubscribe();
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: this.urlBase64ToUint8Array(vapidPublicKey) as any,
          });
        } else {
          throw error;
        }
      } else {
        throw error;
      }
    }

    // Register device with backend
    await this.sendRegistration(options.externalUserId, this.toPlainSubscription(subscription));
  }

  /**
   * Unregister device from push notifications.
   * Only unregisters the current browser/device — other devices for the same user remain active.
   * Also removes this browser's push subscription.
   */
  async unregisterDevice(externalUserId: string): Promise<void> {
    // Get current subscription endpoint for per-device unregister
    let endpoint: string | undefined;

    if (hasServiceWorker()) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const registration of registrations) {
        if (!registration.pushManager) {
          continue;
        }
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          endpoint = subscription.endpoint;
          // Unsubscribe from push manager on this device
          await subscription.unsubscribe();
          break;
        }
      }
    }

    if (!endpoint) {
      const stored = this.getStoredState();
      if (stored && stored.externalUserId === externalUserId) {
        endpoint = stored.endpoint;
      }
    }

    // Old payload shape (no publicKey) kept on purpose: the gateway accepts it from every SDK version.
    await this.request(
      '/sdk/unregister-device',
      { appId: this.appId, payload: encryptPayload({ externalUserId, endpoint }, this.publicKey) },
      'Failed to unregister device'
    );

    const stored = this.getStoredState();
    if (stored && stored.externalUserId === externalUserId) {
      this.clearState();
    }
    this.log('device unregistered', { externalUserId });
  }

  /**
   * Sign this browser in as `externalUserId`: registers the device like {@link registerDevice}
   * and, when a different user was signed in here before, first removes that user's device row
   * for this browser so they stop receiving its pushes.
   */
  async login(
    externalUserId: string,
    options: Omit<RegisterDeviceOptions, 'externalUserId'> = {}
  ): Promise<void> {
    if (!externalUserId) {
      throw new Error('login: externalUserId is required');
    }
    const previous = this.getStoredState();
    if (previous && previous.externalUserId !== externalUserId && previous.endpoint) {
      try {
        await this.request(
          '/sdk/unregister-device',
          {
            appId: this.appId,
            payload: encryptPayload(
              { externalUserId: previous.externalUserId, endpoint: previous.endpoint },
              this.publicKey
            ),
          },
          'Failed to unregister the previous user'
        );
        this.log('previous user unregistered', previous.externalUserId);
      } catch (error) {
        this.log('could not unregister the previous user', error);
      }
    }
    await this.registerDevice({ ...options, externalUserId });
  }

  /**
   * Sign the current user out of this browser: unregisters this device, removes the push
   * subscription and forgets the stored user id. Does nothing when no user is stored.
   */
  async logout(): Promise<void> {
    const state = this.getStoredState();
    if (!state) {
      this.clearState();
      return;
    }
    try {
      await this.unregisterDevice(state.externalUserId);
    } finally {
      this.clearState();
    }
  }

  /** The external user id this browser is registered for, or null when unknown. */
  getExternalUserId(): string | null {
    const state = this.getStoredState();
    return state ? state.externalUserId : null;
  }

  /**
   * Compare this browser's current push subscription with the one last registered and,
   * if the browser rotated it, report the new one to the gateway (keeping user, topics and
   * properties). Runs automatically on init unless `autoSync: false`.
   * @returns True when the gateway was updated.
   */
  async syncSubscription(): Promise<boolean> {
    if (!isSupported()) {
      return false;
    }
    const stored = this.getStoredState();
    if (!stored) {
      this.log('sync: no registered user yet');
      return false;
    }

    const current = await this.getCurrentSubscription();
    if (!current) {
      this.log('sync: no push subscription in this browser');
      return false;
    }
    if (stored.endpoint === current.endpoint) {
      this.log('sync: subscription unchanged');
      return false;
    }

    const subscription = this.toPlainSubscription(current);

    if (!stored.endpoint) {
      // Registered by an older SDK (no endpoint stored): register the current subscription.
      await this.sendRegistration(stored.externalUserId, subscription);
      return true;
    }

    try {
      await this.request(
        '/sdk/refresh-subscription',
        {
          appId: this.appId,
          oldEndpoint: stored.endpoint,
          subscription,
          timezone: this.getTimezone(),
        },
        'Failed to refresh the subscription'
      );
      this.saveState({ externalUserId: stored.externalUserId, endpoint: subscription.endpoint });
      this.log('sync: subscription refreshed');
    } catch (error) {
      if (error instanceof VibeMessageError && error.status === 404) {
        // The old row is gone (expired or removed): register this subscription afresh.
        await this.sendRegistration(stored.externalUserId, subscription);
      } else {
        throw error;
      }
    }
    return true;
  }

  // ─── Topics ───────────────────────────────────────────────────────────────

  /**
   * Subscribe this browser (or every device of the user with `allDevices`) to one or more
   * topics. Names: 1-64 characters of `A-Z a-z 0-9 _ . ~ % -`.
   * @returns The resulting topics, sorted.
   */
  async subscribeToTopic(topic: string | string[], scope?: DeviceScopeOptions): Promise<string[]> {
    const topics = normalizeTopics(topic);
    const target = await this.deviceScope(scope, 'subscribeToTopic');
    const res = await this.sdkRequest<{ topics: string[] }>(
      '/sdk/topics',
      { ...target, subscribe: topics, unsubscribe: [] },
      'Failed to subscribe to topic'
    );
    return res.data?.topics ?? [];
  }

  /**
   * Unsubscribe this browser (or every device of the user with `allDevices`) from topics.
   * @returns The remaining topics, sorted.
   */
  async unsubscribeFromTopic(
    topic: string | string[],
    scope?: DeviceScopeOptions
  ): Promise<string[]> {
    const topics = normalizeTopics(topic);
    const target = await this.deviceScope(scope, 'unsubscribeFromTopic');
    const res = await this.sdkRequest<{ topics: string[] }>(
      '/sdk/topics',
      { ...target, subscribe: [], unsubscribe: topics },
      'Failed to unsubscribe from topic'
    );
    return res.data?.topics ?? [];
  }

  /** Topics this browser (or, with `allDevices`, any device of the user) is subscribed to. */
  async getTopics(scope?: DeviceScopeOptions): Promise<string[]> {
    const target = await this.deviceScope(scope, 'getTopics');
    const res = await this.sdkRequest<{ topics: string[] }>(
      '/sdk/topics',
      { ...target, subscribe: [], unsubscribe: [] },
      'Failed to load topics'
    );
    return res.data?.topics ?? [];
  }

  // ─── Properties ───────────────────────────────────────────────────────────

  /**
   * Set targeting properties on this device (e.g. `{ plan: 'pro', locale: 'en' }`), used by
   * `targets.properties` on the server. Merges with existing ones; a `null` value deletes a key.
   * Pass `replace: true` to replace all properties.
   * @returns The resulting properties.
   */
  async setProperties(
    properties: Record<string, DevicePropertyValue | null>,
    options?: DeviceScopeOptions & { replace?: boolean }
  ): Promise<Record<string, DevicePropertyValue>> {
    validateProperties(properties);
    const target = await this.deviceScope(options, 'setProperties');
    const res = await this.sdkRequest<{ properties: Record<string, DevicePropertyValue> }>(
      '/sdk/properties',
      { ...target, properties, replace: options?.replace === true },
      'Failed to set properties'
    );
    return res.data?.properties ?? {};
  }

  /**
   * Remove the given property keys, or every property when `keys` is omitted.
   * @returns The remaining properties.
   */
  async clearProperties(
    keys?: string | string[],
    scope?: DeviceScopeOptions
  ): Promise<Record<string, DevicePropertyValue>> {
    if (keys === undefined) {
      return this.setProperties({}, { ...scope, replace: true });
    }
    const patch: Record<string, null> = {};
    for (const key of Array.isArray(keys) ? keys : [keys]) {
      patch[key] = null;
    }
    return this.setProperties(patch, scope);
  }

  // ─── Mute ─────────────────────────────────────────────────────────────────

  /**
   * Pause pushes to this device until a `Date`, or for a number of hours (max 30 days).
   * Pushes sent meanwhile are skipped, not queued.
   * @returns The mute end as an ISO string.
   */
  async mute(until: Date | number, scope?: DeviceScopeOptions): Promise<string | null> {
    const iso = resolveMuteUntil(until);
    const target = await this.deviceScope(scope, 'mute');
    const res = await this.sdkRequest<{ mutedUntil: string | null }>(
      '/sdk/mute',
      { ...target, until: iso },
      'Failed to mute notifications'
    );
    return res.data?.mutedUntil ?? null;
  }

  /** Resume pushes to this device. Resolves with `null` (no longer muted). */
  async unmute(scope?: DeviceScopeOptions): Promise<string | null> {
    const target = await this.deviceScope(scope, 'unmute');
    const res = await this.sdkRequest<{ mutedUntil: string | null }>(
      '/sdk/mute',
      { ...target, until: null },
      'Failed to unmute notifications'
    );
    return res.data?.mutedUntil ?? null;
  }

  // ─── Inbox ────────────────────────────────────────────────────────────────

  /**
   * Load the user's notification inbox (newest first) across all their devices.
   * `userHash` must be made on your server with `server.createUserHash(userId)`.
   */
  async getInbox<TData = Record<string, any>>(query: InboxQuery): Promise<InboxPage<TData>> {
    if (!query || !query.userHash) {
      throw new Error('getInbox: userHash is required');
    }
    const externalUserId = await this.resolveUser(query.externalUserId, 'getInbox');
    const res = await this.sdkRequest<InboxPage<TData>>(
      '/sdk/inbox',
      { externalUserId, userHash: query.userHash, limit: query.limit, before: query.before },
      'Failed to load the inbox'
    );
    return res.data ?? { items: [], unreadCount: 0 };
  }

  /**
   * Mark inbox items as read: the given `notificationIds`, or all of them when omitted.
   * @returns The unread count after the change.
   */
  async markInboxRead(options: {
    userHash: string;
    externalUserId?: string;
    notificationIds?: number[];
  }): Promise<{ unreadCount: number }> {
    if (!options || !options.userHash) {
      throw new Error('markInboxRead: userHash is required');
    }
    const externalUserId = await this.resolveUser(options.externalUserId, 'markInboxRead');
    const res = await this.sdkRequest<{ unreadCount: number }>(
      '/sdk/inbox/read',
      { externalUserId, userHash: options.userHash, notificationIds: options.notificationIds },
      'Failed to mark inbox items as read'
    );
    return { unreadCount: res.data?.unreadCount ?? 0 };
  }

  // ─── UI widgets ───────────────────────────────────────────────────────────

  /**
   * Show a pre-permission banner before the browser prompt, so a "no" does not block push
   * forever. Not shown when permission is already decided or the user chose "Later" recently.
   * With `externalUserId` the device is registered on "Allow".
   */
  showSoftAsk(options: SoftAskOptions = {}): Promise<SoftAskResult> {
    return uiShowSoftAsk(this, options);
  }

  /**
   * Render topic toggles (and optional "pause" buttons) into `container`, saved through
   * {@link subscribeToTopic} / {@link mute}.
   * @returns A function that removes the widget.
   */
  mountPreferenceCenter(container: HTMLElement, options: PreferenceCenterOptions): Unmount {
    return uiMountPreferenceCenter(this, container, options);
  }

  /**
   * Render a bell with an unread badge and an inbox dropdown into `container`.
   * @returns A function that removes the widget.
   */
  mountInbox(container: HTMLElement, options: InboxWidgetOptions): Unmount {
    return uiMountInbox(this, container, options);
  }

  /** Platform and installed-app state (iOS Safari needs "Add to Home Screen" before push). */
  getInstallState(): InstallState {
    return uiGetInstallState();
  }

  /**
   * Show step-by-step "Add to Home Screen" instructions on iOS Safari (no-op elsewhere).
   * @returns A function that closes the guide.
   */
  showInstallGuide(options: InstallGuideOptions = {}): Unmount {
    return uiShowInstallGuide(options);
  }
}

/**
 * Create the browser client.
 * @example
 * const client = initNotificationClient({ appId: 'app_…', publicKey: '…' });
 * await client.registerDevice({ externalUserId: 'user-42' });
 */
export function initNotificationClient(options: InitOptions): NotificationClient {
  return new NotificationClient(options);
}
