/**
 * Error codes the gateway returns for /cron-jobs. They mirror `ErrorCodes` in
 * @vibe-message/shared-constants and are a client contract: never branch on message text.
 * Read them with `getApiErrorCode` from `@/store/api`.
 */
export const CRON_ERROR_CODES = {
  LIMIT_REACHED: 'cron-job.limit-reached',
  INVALID_URL: 'cron-job.invalid-url',
  INVALID_SCHEDULE: 'cron-job.invalid-schedule',
  TITLE_REQUIRED: 'cron-job.title-required',
  NOT_FOUND: 'cron-job.not-found',
} as const;
