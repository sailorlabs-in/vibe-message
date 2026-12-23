export const PUSH_RETRY_CONFIG = {
  maxRetries: 3,
  initialDelay: 1000,
  maxDelay: 10000,
  backoffMultiplier: 2,
} as const;

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export const getRetryDelay = (attempt: number): number => {
  const delay =
    PUSH_RETRY_CONFIG.initialDelay * Math.pow(PUSH_RETRY_CONFIG.backoffMultiplier, attempt);
  return Math.min(delay, PUSH_RETRY_CONFIG.maxDelay);
};

/** 429, 5xx and common network errors are worth retrying; other 4xx are permanent. */
export const isRetryableError = (error: any): boolean => {
  if (error.statusCode) {
    if (error.statusCode >= 400 && error.statusCode < 500) {
      return error.statusCode === 429;
    }
    if (error.statusCode >= 500) {
      return true;
    }
  }
  if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT' || error.code === 'ENOTFOUND') {
    return true;
  }
  return false;
};
