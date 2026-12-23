import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { API_BASE_URL } from '@/constants/config';
import { announceSessionExpired } from '@/utils/session';

/**
 * Shared axios instance. The dashboard session lives in httpOnly cookies set by the gateway
 * (`vm_at` access, `vm_rt` refresh), so every request sends credentials and nothing here
 * touches a token.
 */
export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

/**
 * Routes whose 401 the screen handles itself (wrong password, bad reset link) or that are
 * part of the session flow. A 401 from these never triggers a refresh.
 */
const NO_REFRESH =
  /\/(auth\/(login|signup|refresh|logout|forgot-password|reset-password|verify-email|resend-verification)|crypto\/)/;

type RefreshOutcome = 'ok' | 'unauthorized' | 'error';

let refreshInFlight: Promise<RefreshOutcome> | null = null;

/**
 * Rotates the session cookies via POST /auth/refresh. Concurrent 401s share one request,
 * because a refresh token is single use. `unauthorized` means the session is gone; `error`
 * means the server could not be reached.
 */
function refreshSession(): Promise<RefreshOutcome> {
  if (!refreshInFlight) {
    refreshInFlight = api
      .post('/auth/refresh')
      .then((): RefreshOutcome => 'ok')
      .catch(
        (error: AxiosError): RefreshOutcome =>
          error.response?.status === 401 ? 'unauthorized' : 'error'
      )
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

// An expired access cookie is normal (every ~15 minutes): refresh once, then retry the request.
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetriableConfig | undefined;
    if (error.response?.status !== 401 || !config || NO_REFRESH.test(config.url ?? '')) {
      return Promise.reject(error);
    }

    if (config._retry) {
      // Still 401 right after a successful refresh: the session is not usable.
      announceSessionExpired();
      return Promise.reject(error);
    }

    const outcome = await refreshSession();
    if (outcome === 'ok') {
      config._retry = true;
      return api.request(config);
    }
    if (outcome === 'unauthorized') {
      // No hard redirect: the auth state clears and ProtectedRoute sends the user to /login.
      announceSessionExpired();
    }
    return Promise.reject(error);
  }
);
