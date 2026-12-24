'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  getInstallState,
  initNotificationClient,
  initServerClient,
  type InstallState,
  type NotificationClient,
} from 'vibe-message';
import {
  DEFAULT_BASE_URL,
  DEFAULT_OTHER_USER_ID,
  generateUserId,
  loadConfig,
  saveConfig,
  toApiUrl,
} from './config-storage';
import { SW_PATH, SW_SCOPE } from './snippets';
import { DEMO_TOPICS } from './topics';
import type {
  BrowserSupport,
  ClickEntry,
  ConfigField,
  DemoConfig,
  DeviceInfo,
  LogEntry,
  LogLevel,
  PermissionState,
  ReceivedMessage,
  ReceivedVia,
  SendExtras,
  SendResult,
  SendTarget,
  StepErrors,
  StepKey,
} from './types';

interface IncomingPayload {
  title?: string;
  body?: string;
  icon?: string;
}

const EMPTY_CONFIG: DemoConfig = {
  baseUrl: DEFAULT_BASE_URL,
  appId: '',
  publicKey: '',
  secretKey: '',
  userId: '',
  otherUserId: DEFAULT_OTHER_USER_ID,
};

/** A push sent to this browser is matched to its arrival for this long. */
const LATENCY_WINDOW_MS = 60_000;

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error ?? 'Unknown error');

async function findDemoRegistration() {
  if (!('serviceWorker' in navigator)) {
    return undefined;
  }
  const registrations = await navigator.serviceWorker.getRegistrations();
  return registrations.find((r) => r.scope.includes(SW_SCOPE));
}

/**
 * All demo state and every SDK call. The UI components only read from this and call its
 * actions. The SDK calls and arguments are the ones a real integration makes.
 */
export interface UsePushDemoOptions {
  /** Called when a push arrives while this page is visible (the SDK's onMessage). */
  onForegroundMessage?: (message: ReceivedMessage) => void;
}

export function usePushDemo({ onForegroundMessage }: UsePushDemoOptions = {}) {
  const [config, setConfig] = useState<DemoConfig>(EMPTY_CONFIG);
  const [savedConfig, setSavedConfig] = useState<DemoConfig | null>(null);
  const [support, setSupport] = useState<BrowserSupport | null>(null);
  const [permission, setPermission] = useState<PermissionState>('checking');
  const [client, setClient] = useState<NotificationClient | null>(null);
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [earlierEndpoint, setEarlierEndpoint] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);
  const [unregistering, setUnregistering] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [requestingPermission, setRequestingPermission] = useState(false);
  const [sending, setSending] = useState<SendTarget | null>(null);
  const [lastSend, setLastSend] = useState<SendResult | null>(null);
  const [errors, setErrors] = useState<StepErrors>({});
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [inbox, setInbox] = useState<ReceivedMessage[]>([]);
  // SDK 1.2 features
  const [installState, setInstallState] = useState<InstallState | null>(null);
  const [softAsking, setSoftAsking] = useState(false);
  const [sdkToasts, setSdkToasts] = useState(false);
  /** foregroundToasts value of the client in use (it is fixed when the client is created). */
  const [appliedToasts, setAppliedToasts] = useState<boolean | null>(null);
  const [topics, setTopics] = useState<string[] | null>(null);
  const [mutedUntil, setMutedUntil] = useState<string | null>(null);
  const [prefsBusy, setPrefsBusy] = useState<string | null>(null);
  const [clicks, setClicks] = useState<ClickEntry[]>([]);
  /** The client for the current keys, created before registering when the soft ask needs it. */
  const clientRef = useRef<{ key: string; client: NotificationClient } | null>(null);

  const seq = useRef(0);
  const onForegroundRef = useRef(onForegroundMessage);
  useEffect(() => {
    onForegroundRef.current = onForegroundMessage;
  }, [onForegroundMessage]);
  /** When this page last sent a push to its own user id, for the delivery time. */
  const selfSendAt = useRef<number | null>(null);

  const isRegistered = client !== null;

  const addLog = useCallback((level: LogLevel, text: string) => {
    seq.current += 1;
    const entry: LogEntry = {
      id: seq.current,
      time: new Date().toLocaleTimeString([], { hour12: false }),
      level,
      text,
    };
    setLogs((prev) => [entry, ...prev].slice(0, 200));
  }, []);

  const setStepError = useCallback((step: StepKey, message: string | null) => {
    setErrors((prev) => {
      const next = { ...prev };
      if (message) {
        next[step] = message;
      } else {
        delete next[step];
      }
      return next;
    });
  }, []);

  const receive = useCallback((via: ReceivedVia, payload: IncomingPayload, data?: unknown) => {
    const now = Date.now();
    let latencyMs: number | undefined;
    if (
      via === 'foreground' &&
      selfSendAt.current &&
      now - selfSendAt.current < LATENCY_WINDOW_MS
    ) {
      latencyMs = now - selfSendAt.current;
      selfSendAt.current = null;
      setLastSend((prev) =>
        prev && prev.target === 'self' && prev.deliveredInMs === undefined
          ? { ...prev, deliveredInMs: latencyMs }
          : prev
      );
    }
    seq.current += 1;
    const message: ReceivedMessage = {
      id: seq.current,
      via,
      title: payload.title || (via === 'silent' ? 'Silent data' : 'Notification'),
      body: payload.body,
      icon: payload.icon,
      data,
      at: now,
      latencyMs,
    };
    setInbox((prev) => [message, ...prev].slice(0, 20));
    return message;
  }, []);

  // First visit: load saved settings, detect what this browser supports, and look for a
  // push subscription left from an earlier visit.
  useEffect(() => {
    const stored = loadConfig();
    const initial: DemoConfig = {
      baseUrl: stored?.baseUrl || DEFAULT_BASE_URL,
      appId: stored?.appId || '',
      publicKey: stored?.publicKey || '',
      secretKey: stored?.secretKey || '',
      userId: stored?.userId || generateUserId(),
      otherUserId: stored?.otherUserId || DEFAULT_OTHER_USER_ID,
    };
    setConfig(initial);
    if (stored) {
      setSavedConfig(initial);
      addLog('ok', 'Settings loaded from localStorage');
    }

    const detected: BrowserSupport = {
      notifications: 'Notification' in window,
      serviceWorker: 'serviceWorker' in navigator,
      pushManager: 'PushManager' in window,
      secureContext: window.isSecureContext,
    };
    setSupport(detected);
    setPermission(detected.notifications ? Notification.permission : 'unsupported');
    setInstallState(getInstallState());

    findDemoRegistration()
      .then((reg) => reg?.pushManager.getSubscription())
      .then((sub) => {
        if (sub) {
          setEarlierEndpoint(sub.endpoint);
        }
      })
      .catch(() => undefined);
  }, [addLog]);

  // Keep the permission badge live when the user changes it in the site settings.
  useEffect(() => {
    if (!('Notification' in window)) {
      return;
    }
    const sync = () => setPermission(Notification.permission);
    window.addEventListener('focus', sync);
    let status: PermissionStatus | null = null;
    navigator.permissions
      ?.query({ name: 'notifications' })
      .then((s) => {
        status = s;
        s.addEventListener('change', sync);
      })
      .catch(() => undefined);
    return () => {
      window.removeEventListener('focus', sync);
      status?.removeEventListener('change', sync);
    };
  }, []);

  const setField = (field: ConfigField, value: string) =>
    setConfig((prev) => ({ ...prev, [field]: value }));

  const save = () => {
    saveConfig(config);
    setSavedConfig(config);
    addLog('ok', 'Settings saved to localStorage');
    toast.success('Settings saved');
  };

  const newUserId = () => setField('userId', generateUserId());

  const requestPermission = async () => {
    try {
      setRequestingPermission(true);
      setStepError('permission', null);
      addLog('sync', 'Requesting notification permission...');
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        addLog('ok', 'Notification permission granted');
      } else if (result === 'denied') {
        addLog('err', 'Notification permission denied');
        setStepError('permission', 'Notification permission denied');
      } else {
        addLog('warn', 'Notification permission dismissed');
      }
    } catch (error) {
      const msg = errorMessage(error);
      addLog('err', `Permission request failed: ${msg}`);
      setStepError('permission', msg);
    } finally {
      setRequestingPermission(false);
    }
  };

  /**
   * One client per set of keys (and toast setting): the callbacks are attached once, so
   * registering again does not log every message twice.
   */
  const ensureClient = (): NotificationClient | null => {
    const { appId, publicKey, baseUrl } = config;
    if (!appId || !publicKey) {
      return null;
    }
    const key = [toApiUrl(baseUrl), appId, publicKey, sdkToasts].join('|');
    if (clientRef.current?.key === key) {
      return clientRef.current.client;
    }
    const showsToasts = sdkToasts;
    const next = initNotificationClient({
      baseUrl: toApiUrl(baseUrl),
      appId,
      publicKey,
      foregroundToasts: showsToasts ? { position: 'top-right' } : false,
    });

    next.onMessage((payload) => {
      addLog('msg', `onMessage: ${payload.title}`);
      const message = receive('foreground', payload);
      // With foregroundToasts the SDK shows its own toast; otherwise the page does.
      if (!showsToasts) {
        onForegroundRef.current?.(message);
      }
    });
    next.onBackgroundMessage((payload) => {
      addLog('msg', `onBackgroundMessage: ${payload.title}`);
      receive('background', payload);
    });
    next.onSilentMessage((data) => {
      addLog('msg', `onSilentMessage: ${JSON.stringify(data)}`);
      receive('silent', {}, data);
    });
    next.onNotificationClick((event) => {
      addLog(
        'msg',
        `onNotificationClick: ${event.action ? `button "${event.action}"` : 'notification'} → ${event.url}`
      );
      seq.current += 1;
      const entry: ClickEntry = {
        id: seq.current,
        at: Date.now(),
        action: event.action,
        url: event.url,
        title: event.payload?.title || 'Notification',
      };
      setClicks((prev) => [entry, ...prev].slice(0, 10));
    });

    clientRef.current = { key, client: next };
    setAppliedToasts(showsToasts);
    return next;
  };

  const registerDevice = async (isRegenerate = false) => {
    const { appId, publicKey, userId } = config;
    if (!appId || !publicKey || !userId) {
      addLog('err', 'Enter the App ID, public key and your user id first');
      setStepError('register', 'Enter the App ID, public key and your user id in step 1.');
      return;
    }
    try {
      setRegistering(true);
      setStepError('register', null);
      addLog(
        'sync',
        isRegenerate ? 'Registering this browser again...' : 'Initializing notification client...'
      );

      const next = ensureClient();
      if (!next) {
        return;
      }

      addLog('sync', 'Requesting notification permission...');
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== 'granted') {
        addLog('err', 'Notification permission denied');
        setStepError('permission', 'Notification permission denied');
        setStepError('register', 'Notification permission denied');
        return;
      }
      setStepError('permission', null);

      addLog('sync', 'Registering device...');
      await next.registerDevice({
        externalUserId: userId,
        serviceWorkerPath: SW_PATH,
        serviceWorkerScope: SW_SCOPE,
      });

      const reg = await findDemoRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        const keys = sub.toJSON().keys;
        setDevice({ userId, endpoint: sub.endpoint, p256dh: keys?.p256dh, auth: keys?.auth });
      }

      setClient(next);
      setEarlierEndpoint(null);
      void loadPreferences(next);
      addLog('ok', isRegenerate ? 'Device registered again' : 'Device registered');
      toast.success(isRegenerate ? 'Device registered again' : 'Device registered');
    } catch (error) {
      const msg = errorMessage(error);
      addLog('err', `Registration failed: ${msg}`);
      setStepError('register', msg);
      console.error(error);
    } finally {
      setRegistering(false);
    }
  };

  /** Removes the browser's push subscription only. The gateway keeps the device row. */
  const clearRegistration = async () => {
    try {
      setClearing(true);
      addLog('sync', 'Removing the push subscription from this browser...');
      const reg = await findDemoRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await sub.unsubscribe();
        addLog('ok', 'Push subscription removed');
      }
      setClient(null);
      setDevice(null);
      setEarlierEndpoint(null);
      setTopics(null);
      setMutedUntil(null);
      addLog('ok', 'Registration cleared');
      toast.success('Subscription removed');
    } catch (error) {
      const msg = errorMessage(error);
      addLog('err', `Clear failed: ${msg}`);
      setStepError('register', msg);
      console.error(error);
    } finally {
      setClearing(false);
    }
  };

  /** Tells the gateway to stop sending to this user id on this app. */
  const unregisterDevice = async () => {
    if (!client || !config.userId) {
      addLog('err', 'No active registration to unregister');
      return;
    }
    try {
      setUnregistering(true);
      addLog('sync', 'Unregistering device from the server...');
      await client.unregisterDevice(config.userId);
      setClient(null);
      setDevice(null);
      setTopics(null);
      setMutedUntil(null);
      addLog('ok', 'Device unregistered from the server');
      toast.success('Device unregistered');
    } catch (error) {
      const msg = errorMessage(error);
      addLog('err', `Unregister failed: ${msg}`);
      setStepError('register', msg);
      console.error(error);
    } finally {
      setUnregistering(false);
    }
  };

  const send = async (
    target: SendTarget,
    title: string,
    body: string,
    extras: SendExtras = { topic: '', withActions: false, urgency: 'normal' }
  ) => {
    const { appId, secretKey, userId, otherUserId, baseUrl } = config;
    const to = target === 'self' ? userId : otherUserId;
    if (!appId || !secretKey || !to) {
      const msg =
        target === 'self'
          ? 'Enter the App ID and secret key in step 1.'
          : 'Enter the App ID, secret key and the other user id in step 1.';
      addLog('err', msg);
      setStepError('send', msg);
      return;
    }
    const notificationData =
      target === 'self'
        ? {
            title: title || 'Test Notification',
            body: body || 'This is a test notification sent to yourself!',
            icon: '/demo-app/icon.png',
            click_action: '/demo-app/',
          }
        : {
            title: title || 'Notification from Another User',
            body: body || `${userId} sent you a notification!`,
            icon: '/demo-app/icon.png',
            click_action: '/demo-app/',
          };
    const actions = extras.withActions
      ? [
          { action: 'open', title: 'Open demo', url: '/demo-app/#send' },
          { action: 'later', title: 'Later' },
        ]
      : undefined;
    const topicLabel = DEMO_TOPICS.find((t) => t.topic === extras.topic)?.label;
    try {
      setSending(target);
      setStepError('send', null);
      addLog(
        'sync',
        target === 'self'
          ? 'Sending notification to yourself...'
          : `Sending notification to ${to}...`
      );
      const at = Date.now();
      if (target === 'self') {
        selfSendAt.current = at;
      }
      const serverClient = initServerClient({ baseUrl: toApiUrl(baseUrl), appId, secretKey });
      const result = await serverClient.notification({
        notificationData: { ...notificationData, actions },
        externalUsers: [to],
        // SDK 1.2: only devices of that user that follow the topic.
        topics: extras.topic ? [extras.topic] : undefined,
        urgency: extras.urgency === 'normal' ? undefined : extras.urgency,
      });
      setLastSend({
        target,
        to: topicLabel ? `${to} (topic: ${topicLabel})` : to,
        title: notificationData.title,
        notificationId:
          result?.notificationId !== undefined ? String(result.notificationId) : undefined,
        at,
      });
      addLog(
        'ok',
        target === 'self'
          ? 'Notification sent (in-app if this tab is focused, OS push if not)'
          : `Notification sent to ${to}`
      );
      toast.success('Notification sent');
    } catch (error) {
      selfSendAt.current = null;
      const msg = errorMessage(error);
      addLog('err', `Send failed: ${msg}`);
      setStepError('send', msg);
    } finally {
      setSending(null);
    }
  };

  /** Reads this device's topics after registering (SDK 1.2; older gateways answer 404). */
  const loadPreferences = async (c: NotificationClient | null = client) => {
    if (!c) {
      return;
    }
    try {
      setStepError('prefs', null);
      const current = await c.getTopics();
      setTopics(current);
      addLog('ok', `getTopics: ${current.length ? current.join(', ') : 'none'}`);
    } catch (error) {
      const msg = errorMessage(error);
      setTopics(null);
      addLog('warn', `getTopics failed: ${msg}`);
      setStepError('prefs', msg);
    }
  };

  const toggleTopic = async (topic: string, on: boolean) => {
    if (!client) {
      setStepError('prefs', 'Register this browser in step 3 first.');
      return;
    }
    try {
      setPrefsBusy(topic);
      setStepError('prefs', null);
      const next = on
        ? await client.subscribeToTopic(topic)
        : await client.unsubscribeFromTopic(topic);
      setTopics(next);
      addLog('ok', `${on ? 'subscribeToTopic' : 'unsubscribeFromTopic'}('${topic}')`);
    } catch (error) {
      const msg = errorMessage(error);
      addLog('err', `Topic change failed: ${msg}`);
      setStepError('prefs', msg);
    } finally {
      setPrefsBusy(null);
    }
  };

  const pause = async (hours: number | null) => {
    if (!client) {
      setStepError('prefs', 'Register this browser in step 3 first.');
      return;
    }
    try {
      setPrefsBusy(hours === null ? 'resume' : `pause-${hours}`);
      setStepError('prefs', null);
      const until = hours === null ? await client.unmute() : await client.mute(hours);
      setMutedUntil(until);
      addLog(
        'ok',
        hours === null ? 'unmute(): pushes resume' : `mute(${hours}): paused until ${until}`
      );
      toast.success(hours === null ? 'Notifications resumed' : `Paused for ${hours} h`);
    } catch (error) {
      const msg = errorMessage(error);
      addLog('err', `Mute failed: ${msg}`);
      setStepError('prefs', msg);
    } finally {
      setPrefsBusy(null);
    }
  };

  /** SDK 1.2 soft ask: our own banner first, the browser prompt only on "Allow". */
  const softAsk = async () => {
    const c = ensureClient();
    if (!c) {
      setStepError('permission', 'Enter the App ID and public key in step 1 first.');
      return;
    }
    try {
      setSoftAsking(true);
      setStepError('permission', null);
      addLog('sync', 'showSoftAsk: showing the soft prompt...');
      const result = await c.showSoftAsk({
        title: 'Get notifications from this demo?',
        message: 'Only the test pushes you send from this page. You can turn them off any time.',
        allowText: 'Allow',
        laterText: 'Not now',
        icon: '/demo-app/icon.png',
        askAgainAfterDays: 0, // the demo may ask again right away
      });
      addLog(result === 'granted' ? 'ok' : 'warn', `showSoftAsk resolved: ${result}`);
      const state = c.getPermissionState();
      setPermission(state);
      if (result === 'denied') {
        setStepError('permission', 'Notification permission denied');
      }
    } catch (error) {
      const msg = errorMessage(error);
      addLog('err', `Soft ask failed: ${msg}`);
      setStepError('permission', msg);
    } finally {
      setSoftAsking(false);
    }
  };

  const showInstallGuide = () => {
    const c = ensureClient();
    if (c) {
      c.showInstallGuide({ title: 'Add this demo to your Home Screen' });
      addLog('sync', 'showInstallGuide()');
    }
  };

  const clearClicks = () => setClicks([]);
  const clearLogs = () => setLogs([]);
  const clearInbox = () => setInbox([]);

  const configDirty =
    savedConfig === null
      ? Boolean(config.appId || config.publicKey || config.secretKey)
      : JSON.stringify(savedConfig) !== JSON.stringify(config);

  return {
    config,
    configDirty,
    support,
    permission,
    isRegistered,
    device,
    earlierEndpoint,
    registering,
    unregistering,
    clearing,
    requestingPermission,
    sending,
    lastSend,
    errors,
    logs,
    inbox,
    installState,
    softAsking,
    sdkToasts,
    toastsNeedReRegister: isRegistered && appliedToasts !== null && appliedToasts !== sdkToasts,
    topics,
    mutedUntil,
    prefsBusy,
    clicks,
    setSdkToasts,
    softAsk,
    showInstallGuide,
    loadPreferences,
    toggleTopic,
    pause,
    clearClicks,
    setField,
    save,
    newUserId,
    requestPermission,
    registerDevice,
    clearRegistration,
    unregisterDevice,
    send,
    clearLogs,
    clearInbox,
  };
}

export type PushDemo = ReturnType<typeof usePushDemo>;
