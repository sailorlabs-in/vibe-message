import type { BaseQueryFn } from '@reduxjs/toolkit/query';
import type { SerializedError } from '@reduxjs/toolkit';
import axios, { type AxiosRequestConfig } from 'axios';
import { api } from '@/utils/api';

/**
 * RTK Query base query on top of the shared axios instance (`@/utils/api`).
 *
 * The instance already sets `baseURL` (VITE_API_URL or `<origin>/api`), sends the
 * httpOnly session cookies (`withCredentials`) and, on a 401, refreshes the session
 * once and retries; when the refresh fails it announces `vm:session-expired` and the
 * auth state clears. This file only adapts axios to RTK Query:
 * success returns the raw response body (`{ success, data, message? }`),
 * failure returns a normalized `ApiError`.
 */

export type HttpVerb = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface AxiosBaseQueryArgs {
  /** Path below the API base URL, e.g. `/apps/app_x/members`. */
  url: string;
  method?: HttpVerb;
  /** JSON request body. */
  data?: unknown;
  /** Query string parameters (`undefined` values are dropped by axios). */
  params?: Record<string, string | number | boolean | undefined>;
  headers?: Record<string, string>;
  /** Request timeout in milliseconds. */
  timeout?: number;
}

/** One entry of `errors` on `common.validation-error`. */
export interface ApiFieldError {
  field: string;
  message: string;
}

/** Error body of the gateway's GlobalExceptionFilter (see AGENTS.md, "Errors"). */
export interface ApiErrorBody {
  success?: false;
  statusCode?: number;
  /** Human message, safe to show. */
  message: string;
  /** Stable machine code, e.g. `app.limit-reached`. Branch on this, never on `message`. */
  errorCode?: string;
  errors?: ApiFieldError[];
  path?: string;
  timestamp?: string;
  correlationId?: string;
}

/**
 * Error returned by every endpoint.
 * - `status` is the HTTP status when the server answered.
 * - `FETCH_ERROR`: network failure / server unreachable.
 * - `TIMEOUT_ERROR`: the request exceeded its timeout.
 * - `CANCELLED`: the request was aborted (component unmounted, arg changed). Do not toast these.
 */
export interface ApiError {
  status: number | 'FETCH_ERROR' | 'TIMEOUT_ERROR' | 'CANCELLED';
  data: ApiErrorBody;
}

export interface ApiQueryMeta {
  /** HTTP status of the response, when there was one. */
  status?: number;
  /** Value of the `x-request-id` header (correlation id), when present. */
  requestId?: string;
}

function readMessage(body: unknown): string | undefined {
  if (!body || typeof body !== 'object') {
    return typeof body === 'string' && body ? body : undefined;
  }
  const message = (body as { message?: unknown }).message;
  if (typeof message === 'string' && message) {
    return message;
  }
  if (Array.isArray(message) && message.length > 0) {
    return message.filter((m) => typeof m === 'string').join(', ');
  }
  return undefined;
}

function toErrorBody(body: unknown, fallback: string): ApiErrorBody {
  const source = body && typeof body === 'object' ? (body as Partial<ApiErrorBody>) : {};
  return {
    ...source,
    success: false,
    message: readMessage(body) ?? fallback,
  };
}

export const axiosBaseQuery: BaseQueryFn<
  AxiosBaseQueryArgs | string,
  unknown,
  ApiError,
  object,
  ApiQueryMeta
> = async (args, { signal }) => {
  const request: AxiosBaseQueryArgs = typeof args === 'string' ? { url: args } : args;
  const config: AxiosRequestConfig = {
    url: request.url,
    method: request.method ?? 'GET',
    data: request.data,
    params: request.params,
    headers: request.headers,
    timeout: request.timeout,
    signal,
  };

  try {
    const response = await api.request(config);
    return {
      data: response.data,
      meta: {
        status: response.status,
        requestId: response.headers?.['x-request-id'] as string | undefined,
      },
    };
  } catch (err) {
    if (axios.isCancel(err)) {
      return {
        error: { status: 'CANCELLED', data: { success: false, message: 'Request cancelled' } },
      };
    }
    if (axios.isAxiosError(err)) {
      if (err.response) {
        return {
          error: {
            status: err.response.status,
            data: toErrorBody(err.response.data, err.message || 'Request failed'),
          },
          meta: {
            status: err.response.status,
            requestId: err.response.headers?.['x-request-id'] as string | undefined,
          },
        };
      }
      const timedOut = err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT';
      return {
        error: {
          status: timedOut ? 'TIMEOUT_ERROR' : 'FETCH_ERROR',
          data: {
            success: false,
            message: timedOut
              ? 'The server took too long to respond'
              : 'Could not reach the server. Check your connection.',
          },
        },
      };
    }
    return {
      error: {
        status: 'FETCH_ERROR',
        data: {
          success: false,
          message: err instanceof Error ? err.message : 'Unexpected error',
        },
      },
    };
  }
};

// ── Error helpers for components ─────────────────────────────────────────────

/** True for the normalized error produced by `axiosBaseQuery`. */
export function isApiError(error: unknown): error is ApiError {
  return (
    !!error &&
    typeof error === 'object' &&
    'status' in error &&
    'data' in error &&
    !!(error as { data?: unknown }).data &&
    typeof (error as { data?: unknown }).data === 'object'
  );
}

/** True when the request was aborted; such errors should not be shown to the user. */
export function isCancelledError(error: unknown): boolean {
  return isApiError(error) && error.status === 'CANCELLED';
}

/**
 * Message to display for an RTK Query error (`ApiError`), a `SerializedError`
 * (thrown inside `queryFn`/`transformResponse`), a legacy axios error, or an
 * `unwrap()` rejection. Falls back to `fallback` when nothing usable is found.
 */
export function getApiErrorMessage(
  error: ApiError | SerializedError | unknown,
  fallback = 'Something went wrong'
): string {
  if (!error) {
    return fallback;
  }
  if (isApiError(error)) {
    return readMessage(error.data) ?? fallback;
  }
  if (typeof error === 'object') {
    // Legacy axios error (`error.response.data.message`), kept for code being migrated.
    const legacy = (error as { response?: { data?: unknown } }).response?.data;
    const legacyMessage = readMessage(legacy);
    if (legacyMessage) {
      return legacyMessage;
    }
    // SerializedError
    const message = (error as SerializedError).message;
    if (typeof message === 'string' && message) {
      return message;
    }
  }
  return fallback;
}

/** Machine error code (`errorCode`, e.g. `app.limit-reached`), if the server sent one. */
export function getApiErrorCode(error: ApiError | SerializedError | unknown): string | undefined {
  if (!error || typeof error !== 'object') {
    return undefined;
  }
  if (isApiError(error)) {
    return error.data.errorCode;
  }
  const legacy = (error as { response?: { data?: { errorCode?: unknown } } }).response?.data
    ?.errorCode;
  if (typeof legacy === 'string') {
    return legacy;
  }
  const code = (error as SerializedError).code;
  return typeof code === 'string' ? code : undefined;
}

/** Per-field validation messages (`common.validation-error`), keyed by field name. */
export function getApiFieldErrors(
  error: ApiError | SerializedError | unknown
): Record<string, string> {
  if (!isApiError(error) || !Array.isArray(error.data.errors)) {
    return {};
  }
  return error.data.errors.reduce<Record<string, string>>((acc, e) => {
    if (e && typeof e.field === 'string' && !(e.field in acc)) {
      acc[e.field] = e.message;
    }
    return acc;
  }, {});
}
