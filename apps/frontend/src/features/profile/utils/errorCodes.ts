/**
 * Error codes the gateway returns on the account and system-settings routes. They mirror
 * `ErrorCodes` in @vibe-message/shared-constants and are a client contract: branch on
 * these (via `getApiErrorCode`), never on message text.
 */
export const PROFILE_ERROR_CODES = {
  EMAIL_IN_USE: 'user.email-in-use',
  INVALID_CURRENT_PASSWORD: 'auth.invalid-current-password',
  SUPER_ADMIN_SELF_DELETE: 'user.super-admin-self-delete',
  LICENSE_KEY_NOT_ASSIGNED: 'license.key-not-assigned',
  LICENSE_SELF_HOSTED_DISABLED: 'license.self-hosted-disabled',
} as const;
