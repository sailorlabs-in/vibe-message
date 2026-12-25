/**
 * Request and response types of the RTK Query endpoints, checked against the
 * gateway controllers in `apps/gateway/src/app/rest/controllers`. Dates arrive
 * as ISO strings. Field names are the API's (snake_case columns, camelCase
 * request fields where the gateway reads them that way).
 */
import type {
  DevicePropertyValue,
  NotificationAction,
  PushDeliveryOptions,
  PushUrgency,
} from '@vibe-message/shared-constants';
import type {
  App,
  AppMember,
  AppWithStats,
  AuthResponse,
  User,
  UserRole,
  UserStatus,
  Warning,
} from '@/types';

export type { App, AppMember, AppWithStats, AuthResponse, User, UserRole, UserStatus, Warning };
export type { DevicePropertyValue, NotificationAction, PushDeliveryOptions, PushUrgency };

// ── Envelopes ────────────────────────────────────────────────────────────────

/** Success body of most dashboard routes: `{ success: true, data, message? }`. */
export interface ApiEnvelope<T> {
  success: true;
  data: T;
  message?: string;
}

/** Success body of routes that only confirm: `{ success: true, message }`. */
export interface ApiMessageEnvelope {
  success: true;
  message: string;
}

/** Result of mutations whose response carries only a confirmation message. */
export interface MessageResult {
  message: string;
}

// ── Apps ─────────────────────────────────────────────────────────────────────

/** The caller's effective role on an app (`AppWithStats.currentUserRole`). */
export type AppAccessRole = 'owner' | 'moderator' | 'viewer' | 'superadmin';

/** Roles that can be granted when sharing an app. */
export type ShareRole = 'moderator' | 'viewer';

/** GET /apps. `userId` is honoured for super admins only (lists that user's apps). */
export interface GetAppsArg {
  userId?: number;
}

/** POST /apps */
export interface CreateAppRequest {
  name: string;
  description?: string;
}

/** PATCH /apps/:id body. `retention_days` needs `can_manage_retention` (or super admin). */
export interface UpdateAppRequest {
  name?: string;
  description?: string;
  is_active?: boolean;
  /** Days to keep notifications; `null` falls back to the global default. */
  retention_days?: number | null;
  /** Quiet hours 'HH:MM' (24 h, subscriber's local time). Send both or neither; `null` turns them off. */
  quiet_hours_start?: string | null;
  quiet_hours_end?: string | null;
  /** 1–100 visible pushes per device per local day; `null` removes the cap. */
  frequency_cap_per_day?: number | null;
}

export interface UpdateAppArg {
  /** Public app id (`app_…`). */
  id: string;
  data: UpdateAppRequest;
}

/** POST /apps/:id/members */
export interface ShareAppArg {
  appId: string;
  email: string;
  role: ShareRole;
}

/** PATCH /apps/:id/members/:userId */
export interface UpdateMemberRoleArg {
  appId: string;
  /** User id of the member (`AppMember.id`). */
  userId: number;
  role: ShareRole;
}

/** DELETE /apps/:id/members/:userId */
export interface RemoveMemberArg {
  appId: string;
  userId: number;
}

/** One row of GET /apps/:id/subscribers. Only active devices are returned. */
export interface Subscriber {
  id: number;
  external_user_id: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  /** Browser family derived from the push endpoint, e.g. "Chrome", "Firefox", "Web Push". */
  platform: string;
  /** IANA timezone reported by the SDK, when known. */
  timezone?: string | null;
  /** Key/value properties set with `setProperties` (SDK 1.2+). */
  properties?: Record<string, DevicePropertyValue>;
  /** Topics the device is subscribed to (SDK 1.2+). */
  topics?: string[];
  /** The user muted this device until then (ISO); null or past = not muted. */
  muted_until?: string | null;
}

/** One row of GET /apps/:id/topics. */
export interface AppTopic {
  topic: string;
  /** Devices of the app subscribed to it. */
  deviceCount: number;
}

/** GET /apps/system/public: public credentials of the internal "Admin Panel Notifications" app. */
export interface InternalAppCredentials {
  public_app_id: string;
  public_key: string;
  /** Lets the signed-in user's browser read their own inbox (`createUserHash(email)`). */
  user_hash: string;
}

// ── Notifications ────────────────────────────────────────────────────────────

/** Notification content as sent to devices (shared-constants `NotificationPayload`). */
export interface NotificationPayload {
  title: string;
  body?: string;
  icon?: string;
  image?: string;
  click_action?: string;
  data?: Record<string, unknown> | string;
  silent?: boolean;
  /** Up to 2 action buttons (SDK 1.2+ service worker). */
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

/** Who receives a push. Every given filter must match (AND). Omit for every active device. */
export interface PushTargetsInput {
  /** Any of these external user ids. */
  externalUserIds?: string[];
  /** Devices subscribed to any of these topics. */
  topics?: string[];
  /** Every key must match; an array value means any of those values. */
  properties?: Record<string, DevicePropertyValue | DevicePropertyValue[]>;
}

/** POST /apps/:id/push body. */
export interface SendPushRequest {
  notification: NotificationPayload;
  /** Omit (or leave every list empty) to send to every active device of the app. */
  targets?: PushTargetsInput;
  /** ISO date-time; when set the push is scheduled instead of sent now. */
  scheduledAt?: string;
  /** TTL, urgency and collapse key. */
  options?: PushDeliveryOptions;
}

export interface SendPushArg {
  appId: string;
  body: SendPushRequest;
}

/** `data` of POST /apps/:id/push. Delivery is queued, so `sent`/`failed` are usually 0. */
export interface SendPushResult {
  notificationId: number;
  sent: number;
  failed: number;
  message: string;
}

/**
 * One row of GET /apps/:id/notifications (history, newest first, max 100) or
 * `?scheduled=true` (future scheduled pushes, soonest first).
 */
export interface NotificationRecord {
  id: number;
  app_id: number;
  /** AES ciphertext (system key), or plain JSON for legacy rows. Use the payload preview to read it. */
  payload_json: string;
  is_silent: boolean;
  scheduled_at: string | null;
  /** JSON array of external user ids, or `null` for "all devices". */
  target_user_ids: string | null;
  dispatched_at: string | null;
  created_by: number | null;
  created_at: string;
  /** Set when a scheduled push was cancelled before it went out. */
  cancelled_at?: string | null;
  /** JSON array of topics the push targeted, or null. */
  target_topics?: string | null;
  /** JSON object of property filters, or null. */
  target_properties?: string | null;
  /** JSON `PushDeliveryOptions` (ttl, urgency, collapseKey), or null. */
  options_json?: string | null;
  /** Delivery and engagement totals over the notification's logs (history rows). */
  stats?: NotificationStats;
}

/** Per-notification totals, one aggregate over its delivery logs. */
export interface NotificationStats {
  /** Logs (targeted devices). */
  total: number;
  sent: number;
  delivered: number;
  failed: number;
  /** Not sent because the device was muted or hit the frequency cap. */
  skipped: number;
  clicked: number;
  dismissed: number;
}

/** `data` of POST /apps/:id/notifications/:nid/cancel. */
export interface CancelNotificationResult {
  notificationId: number;
  cancelled: true;
}

/** Identifies one notification of one app. */
export interface NotificationRef {
  appId: string;
  notificationId: number;
}

export type NotificationLogStatus = 'PENDING' | 'SENT' | 'FAILED' | 'DELIVERED' | 'SKIPPED';

/** `error_message` of a `SKIPPED` log. */
export type NotificationSkipReason = 'DEVICE_MUTED' | 'FREQUENCY_CAPPED';

/** One row of GET /apps/:id/notifications/:nid/logs (one per targeted device). */
export interface NotificationLogEntry {
  id: number;
  notification_id: number;
  device_token_id: number;
  status: NotificationLogStatus;
  /** Failure text, or the skip reason (`NotificationSkipReason`) of a SKIPPED log. */
  error_message: string | null;
  sent_at: string | null;
  delivered_at?: string | null;
  /** First click on the notification (SDK 1.2+ service worker). */
  clicked_at?: string | null;
  /** Id of the action button clicked, or null for the notification body. */
  clicked_action?: string | null;
  dismissed_at?: string | null;
  /** Read in the in-app inbox (or clicked). */
  read_at?: string | null;
  device_token?: {
    id: number;
    external_user_id: string;
    platform: string;
  };
}

/** GET /apps/:id/notifications/:nid/preview-payload */
export interface NotificationPayloadPreview {
  id: number;
  /** The stored value (ciphertext, or legacy plain JSON). */
  encrypted_payload: string;
  /** Decrypted payload; `{}` when the stored value could not be read. */
  payload: Partial<NotificationPayload>;
  is_encrypted: boolean;
}

// ── Drip campaigns ───────────────────────────────────────────────────────────

/** A drip step as stored (`drip_steps` row). */
export interface DripStepRecord {
  id: number;
  campaign_id: number;
  step_number: number;
  delay_days: number;
  /** JSON `{ title, body }`. */
  notification_payload_json: string;
  /** Local send time `HH:MM:SS` in each device's timezone. */
  scheduled_at_local_time: string | null;
  created_at: string;
}

/** A drip campaign as stored (`drip_campaigns` row with its steps). */
export interface DripCampaignRecord {
  id: number;
  app_id: number;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  steps: DripStepRecord[];
}

/** A drip step in editor form (what the endpoints return). */
export interface DripStep {
  /** Stable key for lists (stringified step row id). */
  id: string;
  stepNumber: number;
  /** Days after the device's drip anchor date. */
  dayDelay: number;
  /** Local send time `HH:MM`. */
  time: string;
  title: string;
  body: string;
}

/** A drip campaign in editor form. */
export interface DripCampaign {
  id: number;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  steps: DripStep[];
}

/** One step of POST /apps/:id/drip-campaign. */
export interface DripStepInput {
  dayDelay: number;
  /** `HH:MM` (or `HH:MM:SS`). */
  time: string;
  title: string;
  body: string;
}

export interface SaveDripCampaignArg {
  appId: string;
  /** Defaults to "Drip Campaign". */
  name?: string;
  isActive: boolean;
  /** Replaces every existing step, in this order. */
  steps: DripStepInput[];
}

// ── HTTP cron jobs ───────────────────────────────────────────────────────────

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD';

export type CronRunStatus = 'SUCCESS' | 'FAILURE';

export interface CronJob {
  id: number;
  user_id: number;
  title: string;
  url: string;
  method: HttpMethod;
  /** Cron expression, e.g. `*\/5 * * * *`. */
  schedule: string;
  timezone: string;
  headers: Record<string, string> | null;
  body: string | null;
  timeout_seconds: number;
  retries: number;
  is_enabled: boolean;
  notify_on_failure: boolean;
  last_run_at: string | null;
  last_status_code: number | null;
  last_duration_ms: number | null;
  last_status: CronRunStatus | null;
  consecutive_failures: number;
  created_at: string;
  updated_at: string;
}

export interface CronJobLog {
  id: number;
  cron_job_id: number;
  triggered_at: string;
  duration_ms: number;
  status_code: number | null;
  status: CronRunStatus;
  response_headers: Record<string, string> | null;
  /** Truncated to 2 KB by the worker. */
  response_body: string | null;
  error_message: string | null;
  is_manual: boolean;
  created_at: string;
}

/** POST /cron-jobs body. The gateway validates and clamps every field. */
export interface CreateCronJobRequest {
  title: string;
  url: string;
  method?: HttpMethod;
  schedule: string;
  timezone?: string;
  headers?: Record<string, string>;
  body?: string;
  /** 5–120 s. */
  timeout_seconds?: number;
  /** 0–3. */
  retries?: number;
  is_enabled?: boolean;
  notify_on_failure?: boolean;
}

/** PATCH /cron-jobs/:id body. */
export type UpdateCronJobRequest = Partial<CreateCronJobRequest>;

export interface UpdateCronJobArg {
  id: number;
  data: UpdateCronJobRequest;
}

/** GET /cron-jobs/:id/logs */
export interface GetCronJobLogsArg {
  id: number;
  /** Defaults to 50 on the server. */
  limit?: number;
}

// ── Super admin ──────────────────────────────────────────────────────────────

/** GET /admin/users */
export interface GetAdminUsersArg {
  status?: UserStatus;
}

export interface UpdateUserStatusArg {
  userId: number;
  status: UserStatus;
}

export interface UpdateUserRoleArg {
  userId: number;
  role: UserRole;
}

export interface UpdateUserAppLimitArg {
  userId: number;
  /** `null` = unlimited. */
  appLimit: number | null;
}

export interface UpdateUserCronJobLimitArg {
  userId: number;
  /** `null` = unlimited. */
  cronJobLimit: number | null;
}

export interface UpdateRetentionPermissionArg {
  userId: number;
  canManageRetention: boolean;
}

export interface SendWarningArg {
  userId: number;
  message: string;
}

/** `data` of DELETE /admin/users/:id. */
export interface DeleteUserResult {
  deletedAppsCount: number;
}

/** One row of GET /admin/notifications: a decrypted push sent through the internal app. */
export interface AdminNotification extends Partial<Omit<NotificationPayload, 'timestamp'>> {
  id: number;
  timestamp: string;
}

// ── Account ──────────────────────────────────────────────────────────────────

/** PATCH /auth/profile */
export interface UpdateProfileRequest {
  name?: string;
  email?: string;
}

/** PATCH /auth/change-password */
export interface ChangePasswordRequest {
  oldPassword: string;
  newPassword: string;
}

/** POST /auth/forgot-password and POST /auth/resend-verification */
export interface EmailRequest {
  email: string;
}

/** POST /auth/reset-password */
export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}

/** POST /auth/verify-email */
export interface VerifyEmailRequest {
  token: string;
}

// ── System ───────────────────────────────────────────────────────────────────

/** GET /system/settings (SMTP fields come from env when `smtp_env_configured`). */
export interface SystemSettings {
  default_retention_days: number;
  smtp_host: string;
  smtp_port: number;
  smtp_secure: boolean;
  smtp_user: string;
  /** Always masked (or empty); send it back unchanged to keep the stored password. */
  smtp_pass: string;
  smtp_from: string;
  /** True when SMTP comes from the environment; the SMTP fields are then read only. */
  smtp_env_configured: boolean;
  hide_forgot_password: boolean;
  hide_email_verification: boolean;
}

/** PUT /system/settings body (super admin). SMTP fields are ignored when set in env. */
export type UpdateSystemSettingsRequest = Partial<Omit<SystemSettings, 'smtp_env_configured'>>;

/** `data` of PUT /system/settings: the stored row (no password, no env flag). */
export interface UpdateSystemSettingsResult {
  default_retention_days: number;
  smtp_host: string | null;
  smtp_port: number | null;
  smtp_secure: boolean | null;
  smtp_user: string | null;
  smtp_from: string | null;
  hide_forgot_password: boolean;
  hide_email_verification: boolean;
}

/** GET /system/public-settings, after decryption. */
export interface PublicSystemSettings {
  is_self_hosted: boolean;
  hide_forgot_password: boolean;
  hide_email_verification: boolean;
}

export type HealthCheckStatus = 'ok' | 'error' | 'degraded';

export interface HealthCheck {
  status: HealthCheckStatus;
  message?: string;
  [key: string]: unknown;
}

export interface QueueJobCounts {
  waiting?: number;
  active?: number;
  completed?: number;
  failed?: number;
  delayed?: number;
}

/** GET /health, plus the measured round trip. */
export interface HealthReport {
  status: 'ok' | 'degraded';
  checks: {
    database?: HealthCheck;
    redis?: HealthCheck & { latencyMs?: number };
    queues?: HealthCheck & {
      pushNotification?: QueueJobCounts;
      activeCronSchedules?: { name: string; pattern?: string | null; next: string | null }[];
    };
    server?: HealthCheck & {
      uptime: number;
      uptimeHuman: string;
      startedAt: string;
      nodeVersion: string;
      platform: string;
      memory: { usedMB: number; totalMB: number };
    };
    scheduler?: HealthCheck & { engine: string; repeatableCount: number };
  };
  timestamp: string;
  /** Client-measured round trip in milliseconds. */
  responseTimeMs: number;
}
