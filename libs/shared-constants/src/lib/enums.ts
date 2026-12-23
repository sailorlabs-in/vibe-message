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
} as const;
export type NotificationLogStatus =
  (typeof NotificationLogStatus)[keyof typeof NotificationLogStatus];
