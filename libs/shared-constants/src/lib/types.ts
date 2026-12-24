import type { UserRole, UserStatus } from './enums';

/** A browser Web Push subscription, as produced by `PushManager.subscribe()`. */
export interface PushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

/** One action button on a notification (browsers show up to 2). */
export interface NotificationAction {
  /** Identifier reported back on click (`event.action`), 1-64 chars. */
  action: string;
  title: string;
  icon?: string;
  /** Page opened when this button is clicked; defaults to the notification's `click_action`. */
  url?: string;
}

/**
 * The notification content sent through the public push API and the SDK.
 * Everything after `silent` is optional and additive (SDK 1.2.0+); older
 * service workers simply ignore fields they do not know.
 */
export interface NotificationPayload {
  title: string;
  body?: string;
  icon?: string;
  image?: string;
  click_action?: string;

  data?: Record<string, any> | string;
  silent?: boolean;

  /** Up to 2 action buttons. */
  actions?: NotificationAction[];
  /** Small monochrome icon shown in the status bar (Android). */
  badge?: string;
  /** Notifications with the same tag replace each other on the device. */
  tag?: string;
  /** With `tag`: alert again when replacing an existing notification. */
  renotify?: boolean;
  /** Keep the notification on screen until the user acts on it. */
  requireInteraction?: boolean;
  /** Vibration pattern in ms, e.g. [200, 100, 200]. */
  vibrate?: number[];
  /** Epoch ms shown as the notification time. */
  timestamp?: number;
  lang?: string;
  dir?: 'auto' | 'ltr' | 'rtl';
}

/** Web Push delivery urgency (RFC 8030). `high` also bypasses quiet hours and frequency caps. */
export type PushUrgency = 'very-low' | 'low' | 'normal' | 'high';

/** Transport options for one push (stored as `notifications.options_json`). */
export interface PushDeliveryOptions {
  /** Seconds the push service keeps the message for an offline device (0-2419200). */
  ttl?: number;
  urgency?: PushUrgency;
  /**
   * Web Push `Topic` header: a newer message with the same key replaces an undelivered
   * older one at the push service. 1-32 chars of [A-Za-z0-9_-].
   */
  collapseKey?: string;
}

/** Property values a device can carry (`device_tokens.properties`). */
export type DevicePropertyValue = string | number | boolean;

/**
 * Who receives a push. All given filters must match (AND):
 * `externalUserIds` (any of), `topics` (subscribed to any of),
 * `properties` (every key equal; an array value means any of those values).
 */
export interface PushTargets {
  externalUserIds?: string[];
  topics?: string[];
  properties?: Record<string, DevicePropertyValue | DevicePropertyValue[]>;
}

/** Engagement events reported by the service worker to `POST /sdk/track-event`. */
export type NotificationEngagementEvent = 'CLICKED' | 'DISMISSED';

/** Claims carried by the dashboard access token (cookie `vm_at`). */
export interface JwtPayload {
  userId: number;
  email: string;
  role: UserRole;
  status: UserStatus;
  /** Session id; the session lives in Redis until logout, revocation or expiry. */
  sid?: string;
  tokenType?: 'access' | 'refresh';
}
