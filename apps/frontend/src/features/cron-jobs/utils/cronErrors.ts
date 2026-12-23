import axios from 'axios';

/**
 * Error codes the gateway returns for /cron-jobs. They mirror `ErrorCodes` in
 * @vibe-message/shared-constants and are a client contract: never branch on message text.
 */
export const CRON_ERROR_CODES = {
  LIMIT_REACHED: 'cron-job.limit-reached',
  INVALID_URL: 'cron-job.invalid-url',
  INVALID_SCHEDULE: 'cron-job.invalid-schedule',
  TITLE_REQUIRED: 'cron-job.title-required',
  NOT_FOUND: 'cron-job.not-found',
} as const;

export interface ApiErrorInfo {
  /** Text to show: the API's `message` when present, otherwise the fallback. */
  message: string;
  errorCode?: string;
  /** True when the request was aborted (e.g. a duplicate GET); show nothing. */
  canceled: boolean;
}

export function readApiError(err: unknown, fallback: string): ApiErrorInfo {
  if (axios.isCancel(err)) {
    return { message: fallback, canceled: true };
  }
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: unknown; errorCode?: unknown } | undefined;
    return {
      message: typeof data?.message === 'string' && data.message ? data.message : fallback,
      errorCode: typeof data?.errorCode === 'string' ? data.errorCode : undefined,
      canceled: false,
    };
  }
  return { message: fallback, canceled: false };
}
