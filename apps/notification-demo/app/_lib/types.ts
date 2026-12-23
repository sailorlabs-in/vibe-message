export interface DemoConfig {
  baseUrl: string;
  appId: string;
  publicKey: string;
  secretKey: string;
  userId: string;
  otherUserId: string;
}

export type ConfigField = keyof DemoConfig;

/** Notification permission, plus the states before we know it or where it cannot exist. */
export type PermissionState = 'checking' | 'unsupported' | NotificationPermission;

export interface BrowserSupport {
  notifications: boolean;
  serviceWorker: boolean;
  pushManager: boolean;
  secureContext: boolean;
}

export interface DeviceInfo {
  userId: string;
  endpoint: string;
  p256dh?: string;
  auth?: string;
}

export type LogLevel = 'ok' | 'err' | 'sync' | 'msg' | 'warn';

export interface LogEntry {
  id: number;
  time: string;
  level: LogLevel;
  text: string;
}

/** How a message reached this page, i.e. which SDK callback fired. */
export type ReceivedVia = 'foreground' | 'background' | 'silent';

export interface ReceivedMessage {
  id: number;
  via: ReceivedVia;
  title: string;
  body?: string;
  icon?: string;
  /** Silent pushes carry only data. */
  data?: unknown;
  at: number;
  /** Time since this page sent a push to itself, when it matches one. */
  latencyMs?: number;
}

export type SendTarget = 'self' | 'other';

export interface SendResult {
  target: SendTarget;
  to: string;
  title: string;
  notificationId?: string;
  at: number;
  /** Set when the push to this browser arrives back on this page. */
  deliveredInMs?: number;
}

export type StepKey = 'permission' | 'register' | 'send';

/** A raw SDK or browser error message, kept per step. */
export type StepErrors = Partial<Record<StepKey, string>>;
