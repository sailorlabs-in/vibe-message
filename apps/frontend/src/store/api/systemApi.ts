import { decryptPayload, SYSTEM_ENCRYPTION_KEY } from '@/utils/crypto';
import { baseApi, CACHE_TIME } from './baseApi';
import type { ApiError } from './baseQuery';
import { unwrapData } from './transform';
import type {
  ApiEnvelope,
  HealthReport,
  InternalAppCredentials,
  PublicSystemSettings,
  SystemSettings,
  UpdateSystemSettingsRequest,
  UpdateSystemSettingsResult,
} from './types';

/** Used when the public settings cannot be loaded or decrypted (same as the old service). */
export const DEFAULT_PUBLIC_SETTINGS: PublicSystemSettings = {
  is_self_hosted: false,
  hide_forgot_password: false,
  hide_email_verification: false,
};

/** Default polling interval for `useGetHealthQuery` (the footer status dot). */
export const HEALTH_POLL_MS = 30_000;

/** Health requests give up after this long, so a hung gateway shows as down. */
const HEALTH_TIMEOUT_MS = 5_000;

function readPublicSettings(raw: unknown): PublicSystemSettings {
  try {
    const value =
      typeof raw === 'string'
        ? decryptPayload<Partial<PublicSystemSettings>>(raw, SYSTEM_ENCRYPTION_KEY)
        : raw;
    if (!value || typeof value !== 'object') {
      return DEFAULT_PUBLIC_SETTINGS;
    }
    const v = value as Partial<PublicSystemSettings>;
    return {
      is_self_hosted: !!v.is_self_hosted,
      hide_forgot_password: !!v.hide_forgot_password,
      hide_email_verification: !!v.hide_email_verification,
    };
  } catch {
    return DEFAULT_PUBLIC_SETTINGS;
  }
}

/**
 * System settings, public login/sign-up flags, internal app credentials and
 * health.
 *
 * Tags: `SystemSettings`, `PublicSettings`, `InternalApp`, `Health`.
 */
export const systemApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /**
     * GET /system/settings: global settings (any signed-in user can read them;
     * the app details screen uses `default_retention_days`).
     */
    getSystemSettings: build.query<SystemSettings, void>({
      query: () => '/system/settings',
      transformResponse: (response: ApiEnvelope<SystemSettings>) => unwrapData(response),
      providesTags: ['SystemSettings'],
    }),

    /** PUT /system/settings (super admin). Refetches the full settings and the public flags. */
    updateSystemSettings: build.mutation<UpdateSystemSettingsResult, UpdateSystemSettingsRequest>({
      query: (body) => ({ url: '/system/settings', method: 'PUT', data: body }),
      transformResponse: (response: ApiEnvelope<UpdateSystemSettingsResult>) =>
        unwrapData(response),
      invalidatesTags: (_result, error) => (error ? [] : ['SystemSettings', 'PublicSettings']),
    }),

    /**
     * GET /system/public-settings (public): the AES-encrypted login/sign-up
     * flags, decrypted. Falls back to `DEFAULT_PUBLIC_SETTINGS` if decryption
     * fails; on a network error the hook reports `isError` and callers should
     * use `DEFAULT_PUBLIC_SETTINGS`. Long cache.
     */
    getPublicSettings: build.query<PublicSystemSettings, void>({
      query: () => '/system/public-settings',
      transformResponse: (response: ApiEnvelope<unknown> | string) =>
        readPublicSettings(
          response && typeof response === 'object' && 'data' in response ? response.data : response
        ),
      providesTags: ['PublicSettings'],
      keepUnusedDataFor: CACHE_TIME.LONG,
    }),

    /** GET /apps/system/public: public id and key of the internal notifications app,
     * and the signed-in user's inbox hash. Long cache. */
    getInternalAppCredentials: build.query<InternalAppCredentials, void>({
      query: () => '/apps/system/public',
      transformResponse: (response: ApiEnvelope<InternalAppCredentials>) => unwrapData(response),
      providesTags: ['InternalApp'],
      keepUnusedDataFor: CACHE_TIME.LONG,
    }),

    /**
     * GET /health with a 5 s timeout and the measured round trip. Use with
     * polling: `useGetHealthQuery(undefined, { pollingInterval: HEALTH_POLL_MS })`.
     * An unreachable gateway shows as `isError` (status `FETCH_ERROR` / `TIMEOUT_ERROR`).
     */
    getHealth: build.query<HealthReport, void>({
      async queryFn(_arg, _api, _extraOptions, baseQuery) {
        const startedAt = Date.now();
        const result = await baseQuery({ url: '/health', timeout: HEALTH_TIMEOUT_MS });
        const responseTimeMs = Date.now() - startedAt;
        if (result.error) {
          return { error: result.error as ApiError };
        }
        const body = result.data as
          | (ApiEnvelope<Omit<HealthReport, 'responseTimeMs'>> & { message?: string })
          | undefined;
        const data = body?.data;
        // Older gateways answered `{ success: true, message: 'Server is running' }`.
        const status: HealthReport['status'] =
          data?.status === 'ok' || (!data && body?.success === true) ? 'ok' : 'degraded';
        return {
          data: {
            status,
            checks: data?.checks ?? {},
            timestamp: data?.timestamp ?? new Date().toISOString(),
            responseTimeMs,
          },
        };
      },
      providesTags: ['Health'],
      keepUnusedDataFor: CACHE_TIME.SHORT,
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetSystemSettingsQuery,
  useUpdateSystemSettingsMutation,
  useGetPublicSettingsQuery,
  useGetInternalAppCredentialsQuery,
  useGetHealthQuery,
} = systemApi;
