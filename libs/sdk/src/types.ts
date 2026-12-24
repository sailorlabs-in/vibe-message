// ─── Service worker → page messages ────────────────────────────────────────────

export interface ForegroundMessage {
  type: 'FOREGROUND_MESSAGE';
  payload: NotificationPayload;
}

export interface BackgroundMessage {
  type: 'BACKGROUND_MESSAGE';
  payload: NotificationPayload;
}

export interface SilentMessage {
  type: 'SILENT_MESSAGE';
  data: Record<string, any>;
}

/** Posted by the service worker (1.2.0+) when a notification or one of its buttons is clicked. */
export interface NotificationClickMessage {
  type: 'NOTIFICATION_CLICK';
  event: NotificationClickEvent;
}

export type ServiceWorkerMessage =
  | ForegroundMessage
  | BackgroundMessage
  | SilentMessage
  | NotificationClickMessage;

// ─── Notification payload ──────────────────────────────────────────────────────

/** One action button (browsers show up to 2). */
export interface NotificationAction {
  /** Id reported back on click, 1-64 chars. */
  action: string;
  title: string;
  icon?: string;
  /** Page opened when this button is clicked; defaults to `click_action`. */
  url?: string;
}

/** Notification payload as delivered to the device. `TData` types the custom `data`. */
export interface NotificationPayload<TData = Record<string, any>> {
  title: string;
  body?: string;
  icon?: string;
  image?: string;
  click_action?: string;
  data?: TData | string;
  silent?: boolean;
  actions?: NotificationAction[];
  badge?: string;
  tag?: string;
  renotify?: boolean;
  requireInteraction?: boolean;
  vibrate?: number[];
  timestamp?: number;
  lang?: string;
  dir?: 'auto' | 'ltr' | 'rtl';
  /** Injected by the gateway; used for delivery, click and dismiss receipts. */
  notificationLogId?: number;
}

export interface NotificationClickEvent<TData = Record<string, any>> {
  /** Action button id, or undefined when the notification body was clicked. */
  action?: string;
  /** Absolute URL that was opened or focused. */
  url: string;
  payload: NotificationPayload<TData>;
  notificationLogId?: number;
}

// ─── Callbacks ────────────────────────────────────────────────────────────────

export type MessageCallback<TData = Record<string, any>> = (
  payload: NotificationPayload<TData>
) => void;
export type SilentMessageCallback = (data: Record<string, any>) => void;
export type NotificationClickCallback<TData = Record<string, any>> = (
  event: NotificationClickEvent<TData>
) => void;

// ─── Client options ───────────────────────────────────────────────────────────

export interface ToastOptions {
  /** Default 'top-right'. */
  position?: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
  /** Auto-hide after ms; 0 keeps it until closed. Default 6000. */
  duration?: number;
  /** Default 'auto' (follows prefers-color-scheme). */
  theme?: 'light' | 'dark' | 'auto';
}

export interface InitOptions {
  baseUrl?: string;
  appId: string;
  publicKey: string;
  /** Log every step to the console. Default false. */
  debug?: boolean;
  /**
   * Re-check the push subscription on init and report a changed endpoint to the gateway
   * (covers browsers that rotate subscriptions). Default true.
   */
  autoSync?: boolean;
  /**
   * Show an in-page toast for pushes that arrive while the page is visible, instead of
   * nothing. `onMessage` callbacks still run. Default false.
   */
  foregroundToasts?: boolean | ToastOptions;
}

export interface RegisterDeviceOptions {
  externalUserId: string;
  serviceWorkerPath?: string;
  serviceWorkerScope?: string;
}

export interface PushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export type PermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export interface InstallState {
  platform: 'ios' | 'android' | 'desktop' | 'other';
  /** Running as an installed web app (display-mode standalone). */
  standalone: boolean;
  /** iOS/iPadOS Safari: push only works after "Add to Home Screen". */
  needsInstallForPush: boolean;
}

// ─── Topics, properties, mute ────────────────────────────────────────────────

/** Topic names: 1-64 chars of [A-Za-z0-9_.~%-]. */
export type DevicePropertyValue = string | number | boolean;

// ─── Inbox ────────────────────────────────────────────────────────────────────

export interface InboxItem<TData = Record<string, any>> {
  notificationId: number;
  title: string;
  body?: string;
  icon?: string;
  image?: string;
  click_action?: string;
  data?: TData | string;
  createdAt: string;
  readAt: string | null;
  clickedAt: string | null;
}

export interface InboxPage<TData = Record<string, any>> {
  items: InboxItem<TData>[];
  unreadCount: number;
}

export interface InboxQuery {
  /** HMAC-SHA256 (hex) of the external user id, keyed with the app secret key. Made on your server: `server.createUserHash(userId)`. */
  userHash: string;
  /** Defaults to the user from `registerDevice`/`login`. */
  externalUserId?: string;
  /** 1-100, default 20. */
  limit?: number;
  /** Return items older than this notification id (pagination). */
  before?: number;
}

export interface InboxWidgetOptions {
  userHash: string;
  externalUserId?: string;
  title?: string;
  emptyText?: string;
  /** Poll for new items every ms; default 60000, 0 disables. */
  pollInterval?: number;
  theme?: 'light' | 'dark' | 'auto';
  /** Called when an item is clicked; by default its `click_action` is opened. */
  onItemClick?: (item: InboxItem) => void;
}

// ─── UI widgets ───────────────────────────────────────────────────────────────

export type SoftAskResult = 'granted' | 'denied' | 'later' | 'dismissed' | 'unsupported';

export interface SoftAskOptions {
  title?: string;
  message?: string;
  allowText?: string;
  laterText?: string;
  /** After "Later" or close, do not show again for this many days. Default 7. */
  askAgainAfterDays?: number;
  /** Also register the device on "Allow" (otherwise only the permission is requested). */
  externalUserId?: string;
  serviceWorkerPath?: string;
  position?: 'top' | 'bottom' | 'center';
  theme?: 'light' | 'dark' | 'auto';
  icon?: string;
}

export interface PreferenceCategory {
  topic: string;
  label: string;
  description?: string;
  /** Subscribed by default when the user has never saved preferences. */
  defaultOn?: boolean;
}

export interface PreferenceCenterOptions {
  categories: PreferenceCategory[];
  title?: string;
  /** Offer "Pause for 1 h / 8 h / 24 h" (uses `mute`). Default true. */
  allowPause?: boolean;
  theme?: 'light' | 'dark' | 'auto';
  onChange?: (topics: string[]) => void;
}

export interface InstallGuideOptions {
  title?: string;
  message?: string;
  theme?: 'light' | 'dark' | 'auto';
}

/** Returned by every `mount*` helper: removes the widget and its listeners. */
export type Unmount = () => void;
