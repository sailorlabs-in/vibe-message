/**
 * Stable machine-readable error codes, format `<domain>.<kebab-reason>`.
 * Append-only: clients (frontend, SDK) may depend on a code, never rename one.
 */
export const ErrorCodes = {
  VALIDATION_ERROR: 'common.validation-error',
  BAD_REQUEST: 'common.bad-request',
  UNAUTHORIZED: 'common.unauthorized',
  FORBIDDEN: 'common.forbidden',
  NOT_FOUND: 'common.not-found',
  CONFLICT: 'common.conflict',
  TOO_MANY_REQUESTS: 'common.too-many-requests',
  INVALID_JSON: 'common.invalid-json',
  PAYLOAD_TOO_LARGE: 'common.payload-too-large',
  INTERNAL_ERROR: 'common.internal-error',

  // auth
  AUTH_EMAIL_ALREADY_EXISTS: 'auth.email-already-exists',
  AUTH_INVALID_CREDENTIALS: 'auth.invalid-credentials',
  AUTH_TOKEN_MISSING: 'auth.token-missing',
  AUTH_INVALID_TOKEN: 'auth.invalid-token',
  AUTH_AUTHENTICATION_FAILED: 'auth.authentication-failed',
  AUTH_ACCOUNT_NOT_APPROVED: 'auth.account-not-approved',
  AUTH_INSUFFICIENT_PERMISSIONS: 'auth.insufficient-permissions',
  AUTH_INVALID_CURRENT_PASSWORD: 'auth.invalid-current-password',
  AUTH_INVALID_RESET_TOKEN: 'auth.invalid-reset-token',
  AUTH_INVALID_VERIFICATION_TOKEN: 'auth.invalid-verification-token',
  AUTH_ALREADY_VERIFIED: 'auth.already-verified',
  AUTH_VERIFICATION_EMAIL_FAILED: 'auth.verification-email-failed',
  AUTH_SESSION_EXPIRED: 'auth.session-expired',
  AUTH_UNREADABLE_PASSWORD: 'auth.unreadable-password',
  AUTH_WEAK_PASSWORD: 'auth.weak-password',

  // users
  USER_NOT_FOUND: 'user.not-found',
  USER_EMAIL_IN_USE: 'user.email-in-use',
  USER_NO_PROFILE_FIELDS: 'user.no-profile-fields',
  USER_SUPER_ADMIN_SELF_DELETE: 'user.super-admin-self-delete',
  USER_SUPER_ADMIN_PROTECTED: 'user.super-admin-protected',
  USER_DELETE_FORBIDDEN: 'user.delete-forbidden',

  // enterprise licensing
  LICENSE_SELF_HOSTED_DISABLED: 'license.self-hosted-disabled',
  LICENSE_KEY_NOT_ASSIGNED: 'license.key-not-assigned',

  // apps
  APP_NOT_FOUND: 'app.not-found',
  APP_LIMIT_REACHED: 'app.limit-reached',
  APP_INTERNAL_PROTECTED: 'app.internal-protected',
  APP_PERMISSION_DENIED: 'app.permission-denied',
  APP_VIEWER_FORBIDDEN: 'app.viewer-forbidden',
  APP_INVALID_CREDENTIALS: 'app.invalid-credentials',
  APP_INVALID_SDK_CREDENTIALS: 'app.invalid-sdk-credentials',
  APP_INACTIVE: 'app.inactive',
  APP_MEMBER_NOT_FOUND: 'app.member-not-found',
  APP_MEMBER_ALREADY_OWNER: 'app.member-already-owner',
  APP_MEMBER_ALREADY_EXISTS: 'app.member-already-exists',

  // encrypted SDK / server payloads
  PAYLOAD_REQUIRED: 'payload.required',
  PAYLOAD_INVALID_ENCRYPTION: 'payload.invalid-encryption',

  // notifications, devices, drip
  NOTIFICATION_NOT_FOUND: 'notification.not-found',
  DEVICE_NOT_FOUND: 'device.not-found',
  DRIP_CAMPAIGN_NOT_FOUND: 'drip.campaign-not-found',
  NOTIFICATION_NOT_CANCELLABLE: 'notification.not-cancellable',
  PUSH_BATCH_TOO_LARGE: 'push.batch-too-large',
  INBOX_INVALID_USER_HASH: 'inbox.invalid-user-hash',

  // system settings
  SYSTEM_INVALID_RETENTION_DAYS: 'system.invalid-retention-days',

  // HTTP cron jobs
  CRON_JOB_NOT_FOUND: 'cron-job.not-found',
  CRON_JOB_LIMIT_REACHED: 'cron-job.limit-reached',
  CRON_JOB_INVALID_URL: 'cron-job.invalid-url',
  CRON_JOB_INVALID_SCHEDULE: 'cron-job.invalid-schedule',
  CRON_JOB_TITLE_REQUIRED: 'cron-job.title-required',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];

export interface ErrorDefinition {
  status: number;
  message: string;
}

/** Default HTTP status and message of every error code. */
export const ERROR_DEFINITIONS: Record<ErrorCode, ErrorDefinition> = {
  [ErrorCodes.VALIDATION_ERROR]: { status: 400, message: 'Validation failed' },
  [ErrorCodes.BAD_REQUEST]: { status: 400, message: 'Bad request' },
  [ErrorCodes.UNAUTHORIZED]: { status: 401, message: 'Unauthorized' },
  [ErrorCodes.FORBIDDEN]: { status: 403, message: 'Forbidden' },
  [ErrorCodes.NOT_FOUND]: { status: 404, message: 'Resource not found' },
  [ErrorCodes.CONFLICT]: { status: 409, message: 'Resource already exists' },
  [ErrorCodes.TOO_MANY_REQUESTS]: {
    status: 429,
    message: 'Too many requests. Please slow down.',
  },
  [ErrorCodes.INVALID_JSON]: {
    status: 400,
    message: 'Request body is not valid JSON',
  },
  [ErrorCodes.PAYLOAD_TOO_LARGE]: {
    status: 413,
    message: 'Request body is too large',
  },
  [ErrorCodes.INTERNAL_ERROR]: {
    status: 500,
    message: 'Internal server error',
  },

  // auth
  [ErrorCodes.AUTH_EMAIL_ALREADY_EXISTS]: {
    status: 409,
    message: 'User with this email already exists',
  },
  [ErrorCodes.AUTH_INVALID_CREDENTIALS]: { status: 401, message: 'Invalid credentials' },
  [ErrorCodes.AUTH_TOKEN_MISSING]: { status: 401, message: 'No token provided' },
  [ErrorCodes.AUTH_INVALID_TOKEN]: { status: 401, message: 'Invalid token' },
  [ErrorCodes.AUTH_AUTHENTICATION_FAILED]: { status: 401, message: 'Authentication failed' },
  [ErrorCodes.AUTH_ACCOUNT_NOT_APPROVED]: {
    status: 403,
    message: 'Your account is pending approval or has been banned',
  },
  [ErrorCodes.AUTH_INSUFFICIENT_PERMISSIONS]: { status: 403, message: 'Insufficient permissions' },
  [ErrorCodes.AUTH_INVALID_CURRENT_PASSWORD]: {
    status: 400,
    message: 'Current password is incorrect',
  },
  [ErrorCodes.AUTH_INVALID_RESET_TOKEN]: {
    status: 400,
    message: 'Invalid or expired password reset token. Please request a new one.',
  },
  [ErrorCodes.AUTH_INVALID_VERIFICATION_TOKEN]: {
    status: 400,
    message: 'Invalid or expired email verification token. Please request a new verification link.',
  },
  [ErrorCodes.AUTH_ALREADY_VERIFIED]: {
    status: 400,
    message: 'Account is already verified or banned',
  },
  [ErrorCodes.AUTH_VERIFICATION_EMAIL_FAILED]: {
    status: 400,
    message: 'Failed to send verification email',
  },
  [ErrorCodes.AUTH_SESSION_EXPIRED]: {
    status: 401,
    message: 'Your session has expired. Please sign in again.',
  },
  [ErrorCodes.AUTH_UNREADABLE_PASSWORD]: {
    status: 400,
    message: 'The password could not be read. Reload the page and try again.',
  },
  [ErrorCodes.AUTH_WEAK_PASSWORD]: {
    status: 400,
    message: 'Password must be at least 6 characters',
  },

  // users
  [ErrorCodes.USER_NOT_FOUND]: { status: 404, message: 'User not found' },
  [ErrorCodes.USER_EMAIL_IN_USE]: { status: 403, message: 'Email is already in use' },
  [ErrorCodes.USER_NO_PROFILE_FIELDS]: {
    status: 400,
    message: 'At least one field (name or email) must be provided',
  },
  [ErrorCodes.USER_SUPER_ADMIN_SELF_DELETE]: {
    status: 403,
    message: 'Super admin cannot delete their own account',
  },
  [ErrorCodes.USER_SUPER_ADMIN_PROTECTED]: {
    status: 403,
    message: 'Cannot delete super admin accounts',
  },
  [ErrorCodes.USER_DELETE_FORBIDDEN]: {
    status: 403,
    message: 'Only super admin can delete users',
  },

  // enterprise licensing
  [ErrorCodes.LICENSE_SELF_HOSTED_DISABLED]: {
    status: 403,
    message: 'Licensing actions are disabled in self-hosted deployments',
  },
  [ErrorCodes.LICENSE_KEY_NOT_ASSIGNED]: {
    status: 400,
    message: 'User does not have an assigned enterprise key',
  },

  // apps
  [ErrorCodes.APP_NOT_FOUND]: { status: 404, message: 'App not found' },
  [ErrorCodes.APP_LIMIT_REACHED]: { status: 403, message: 'You have reached your app limit' },
  [ErrorCodes.APP_INTERNAL_PROTECTED]: {
    status: 403,
    message: 'The internal notifications app cannot be modified.',
  },
  [ErrorCodes.APP_PERMISSION_DENIED]: {
    status: 403,
    message: 'You do not have permission to edit this app',
  },
  [ErrorCodes.APP_VIEWER_FORBIDDEN]: {
    status: 403,
    message: 'Viewers cannot perform this action',
  },
  [ErrorCodes.APP_INVALID_CREDENTIALS]: { status: 403, message: 'Invalid app credentials' },
  [ErrorCodes.APP_INVALID_SDK_CREDENTIALS]: { status: 403, message: 'Invalid SDK credentials' },
  [ErrorCodes.APP_INACTIVE]: { status: 403, message: 'app is not activated' },
  [ErrorCodes.APP_MEMBER_NOT_FOUND]: { status: 404, message: 'Member not found' },
  [ErrorCodes.APP_MEMBER_ALREADY_OWNER]: {
    status: 400,
    message: 'This user is already the owner of the app',
  },
  [ErrorCodes.APP_MEMBER_ALREADY_EXISTS]: {
    status: 400,
    message: 'This user is already a member of this app',
  },

  // encrypted SDK / server payloads
  [ErrorCodes.PAYLOAD_REQUIRED]: { status: 400, message: 'appId and payload are required' },
  [ErrorCodes.PAYLOAD_INVALID_ENCRYPTION]: {
    status: 400,
    message: 'Invalid payload encryption',
  },

  // notifications, devices, drip
  [ErrorCodes.NOTIFICATION_NOT_FOUND]: { status: 404, message: 'Notification not found' },
  [ErrorCodes.DEVICE_NOT_FOUND]: { status: 404, message: 'Device token not found' },
  [ErrorCodes.DRIP_CAMPAIGN_NOT_FOUND]: {
    status: 404,
    message: 'No active drip campaign found for this app',
  },
  [ErrorCodes.NOTIFICATION_NOT_CANCELLABLE]: {
    status: 409,
    message: 'Only scheduled notifications that have not been sent can be cancelled',
  },
  [ErrorCodes.PUSH_BATCH_TOO_LARGE]: {
    status: 400,
    message: 'A batch can hold at most 100 messages',
  },
  [ErrorCodes.INBOX_INVALID_USER_HASH]: {
    status: 401,
    message: 'Invalid user hash for this user',
  },

  // system settings
  [ErrorCodes.SYSTEM_INVALID_RETENTION_DAYS]: {
    status: 400,
    message: 'Invalid retention days value.',
  },

  // HTTP cron jobs
  [ErrorCodes.CRON_JOB_NOT_FOUND]: { status: 404, message: 'Cron job not found' },
  [ErrorCodes.CRON_JOB_LIMIT_REACHED]: {
    status: 403,
    message: 'You have reached your maximum limit of cron jobs',
  },
  [ErrorCodes.CRON_JOB_INVALID_URL]: { status: 400, message: 'Target URL is required' },
  [ErrorCodes.CRON_JOB_INVALID_SCHEDULE]: {
    status: 400,
    message: 'Schedule expression is required',
  },
  [ErrorCodes.CRON_JOB_TITLE_REQUIRED]: { status: 400, message: 'Title is required' },
};
