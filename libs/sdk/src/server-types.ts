import type { DevicePropertyValue, NotificationAction } from './types';

export interface ServerInitOptions {
  baseUrl?: string;
  appId: string;
  secretKey: string;
}

/** Visible notification content sent from your server. `TData` types `data`. */
export interface NotificationData<TData = Record<string, any>> {
  title?: string;
  body?: string;
  icon?: string;
  image?: string;
  click_action?: string;
  data?: TData | string;
  actions?: NotificationAction[];
  badge?: string;
  tag?: string;
  renotify?: boolean;
  requireInteraction?: boolean;
  vibrate?: number[];
  timestamp?: number;
  lang?: string;
  dir?: 'auto' | 'ltr' | 'rtl';
}

export type PushUrgency = 'very-low' | 'low' | 'normal' | 'high';

/** Targeting and delivery options shared by `notification`, `silentNotification` and `sendEach`. */
export interface SendOptions {
  /** Only these users (any of). */
  externalUsers?: string[];
  /** Only devices subscribed to one of these topics. */
  topics?: string[];
  /** Only devices whose properties match every key (array value = any of). */
  properties?: Record<string, DevicePropertyValue | DevicePropertyValue[]>;
  scheduledAt?: string | Date;
  /** Seconds the push service keeps the message for an offline device. */
  ttl?: number;
  /** `high` also bypasses the app's quiet hours and frequency cap. */
  urgency?: PushUrgency;
  /** A newer push with the same key replaces an undelivered older one (1-32 chars, [A-Za-z0-9_-]). */
  collapseKey?: string;
  /** Same key within 24 h returns the first result instead of sending again. */
  idempotencyKey?: string;
}

export interface SendResult {
  notificationId: number;
  sent: number;
  failed: number;
  message: string;
}

export interface BatchMessage<TData = Record<string, any>> extends SendOptions {
  notificationData?: NotificationData<TData>;
  /** Silent (data-only) message instead of `notificationData`. */
  silentData?: Record<string, any>;
}

export interface BatchResultItem {
  index: number;
  success: boolean;
  notificationId?: number;
  errorCode?: string;
  message?: string;
}

export interface NotificationStats {
  total: number;
  pending: number;
  sent: number;
  delivered: number;
  failed: number;
  skipped: number;
  clicked: number;
  dismissed: number;
}

export interface NotificationStatusLog {
  logId: number;
  externalUserId: string;
  status: 'PENDING' | 'SENT' | 'FAILED' | 'DELIVERED' | 'SKIPPED';
  errorMessage: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  clickedAt: string | null;
  clickedAction: string | null;
  dismissedAt: string | null;
}

export interface NotificationStatus {
  notificationId: number;
  status: 'scheduled' | 'pending' | 'dispatched' | 'cancelled';
  scheduledAt: string | null;
  dispatchedAt: string | null;
  cancelledAt: string | null;
  stats: NotificationStats;
  logs?: NotificationStatusLog[];
}
