/**
 * Domain enums shared by every app and lib. Values are stored as-is in the
 * database (varchar columns), so never rename an existing value.
 */

export const UserRole = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const UserStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  BANNED: 'BANNED',
} as const;
export type UserStatus = (typeof UserStatus)[keyof typeof UserStatus];

/** Role of a user on an app (`app_members.role`). The app creator is `owner`. */
export const AppMemberRole = {
  OWNER: 'owner',
  MODERATOR: 'moderator',
  VIEWER: 'viewer',
} as const;
export type AppMemberRole = (typeof AppMemberRole)[keyof typeof AppMemberRole];

/** Delivery state of one notification to one device (`notification_logs.status`). */
export const NotificationLogStatus = {
  PENDING: 'PENDING',
  SENT: 'SENT',
  FAILED: 'FAILED',
  DELIVERED: 'DELIVERED',
  /** Not sent on purpose: device muted or frequency cap reached (reason in `error_message`). */
  SKIPPED: 'SKIPPED',
} as const;
export type NotificationLogStatus =
  (typeof NotificationLogStatus)[keyof typeof NotificationLogStatus];

/** Why a log was `SKIPPED` (stored as `notification_logs.error_message`). */
export const NotificationSkipReason = {
  DEVICE_MUTED: 'DEVICE_MUTED',
  FREQUENCY_CAPPED: 'FREQUENCY_CAPPED',
} as const;
export type NotificationSkipReason =
  (typeof NotificationSkipReason)[keyof typeof NotificationSkipReason];
