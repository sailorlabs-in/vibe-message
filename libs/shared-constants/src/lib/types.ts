import type { UserRole, UserStatus } from './enums';

/** A browser Web Push subscription, as produced by `PushManager.subscribe()`. */
export interface PushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

/** The notification content sent through the public push API and the SDK. */
export interface NotificationPayload {
  title: string;
  body?: string;
  icon?: string;
  image?: string;
  click_action?: string;

  data?: Record<string, any> | string;
  silent?: boolean;
}

/** Claims carried by the dashboard JWT. */
export interface JwtPayload {
  userId: number;
  email: string;
  role: UserRole;
  status: UserStatus;
}
