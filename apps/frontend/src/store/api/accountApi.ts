import { logoutUser, setUser } from '@/store/slices/authSlice';
import { encryptPasswords } from '@/utils/passwordEncryption';
import { baseApi } from './baseApi';
import type { ApiError, AxiosBaseQueryArgs } from './baseQuery';
import { unwrapData, unwrapList, unwrapMessage } from './transform';
import type {
  ApiEnvelope,
  ApiMessageEnvelope,
  ChangePasswordRequest,
  EmailRequest,
  MessageResult,
  ResetPasswordRequest,
  UpdateProfileRequest,
  User,
  VerifyEmailRequest,
  Warning,
} from './types';

/**
 * The signed-in user's own account (`/auth/*`, `/user/enterprise-key/*`,
 * `/apps/user/warnings`).
 *
 * The session itself (login, signup, logout, `getCurrentUser`) stays
 * in `authSlice`. Mutations here that return the user write it into
 * `state.auth.user` (`setUser`) and into the `getMe` cache, so every screen
 * reading either one updates at once.
 *
 * Password fields are RSA-OAEP encrypted (`@/utils/passwordEncryption`) before they are sent.
 *
 * Tags: `Me`, `Warnings`.
 */
export const accountApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /** GET /auth/me: fresh copy of the user; also refreshes `state.auth.user`. */
    getMe: build.query<User, void>({
      query: () => '/auth/me',
      transformResponse: (response: ApiEnvelope<User>) => unwrapData(response),
      providesTags: ['Me'],
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(setUser(data));
        } catch {
          // authSlice keeps the previous user.
        }
      },
    }),

    /** GET /apps/user/warnings: warnings a super admin sent to the signed-in user, newest first. */
    getMyWarnings: build.query<Warning[], void>({
      query: () => '/apps/user/warnings',
      transformResponse: (response: ApiEnvelope<Warning[]>) => unwrapList(response),
      providesTags: ['Warnings'],
    }),

    /** PATCH /auth/profile. Fails with `user.email-in-use`. Updates `state.auth.user`. */
    updateProfile: build.mutation<User, UpdateProfileRequest>({
      query: (body) => ({ url: '/auth/profile', method: 'PATCH', data: body }),
      transformResponse: (response: ApiEnvelope<User>) => unwrapData(response),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        await writeMeOnSuccess(dispatch, queryFulfilled);
      },
    }),

    /**
     * PATCH /auth/change-password, both passwords encrypted. Fails with
     * `auth.invalid-current-password`, `auth.weak-password` or `auth.unreadable-password`.
     */
    changePassword: build.mutation<MessageResult, ChangePasswordRequest>({
      async queryFn({ oldPassword, newPassword }, _api, _extraOptions, baseQuery) {
        let encrypted: string[];
        try {
          encrypted = await encryptPasswords([oldPassword, newPassword]);
        } catch {
          return { error: ENCRYPTION_ERROR };
        }
        return sendMessageRequest(baseQuery, {
          url: '/auth/change-password',
          method: 'PATCH',
          data: { oldPassword: encrypted[0], newPassword: encrypted[1] },
        });
      },
    }),

    /** POST /user/enterprise-key/request (cloud only). Updates `state.auth.user`. */
    requestEnterpriseKey: build.mutation<User, void>({
      query: () => ({ url: '/user/enterprise-key/request', method: 'POST' }),
      transformResponse: (response: ApiEnvelope<User>) => unwrapData(response),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        await writeMeOnSuccess(dispatch, queryFulfilled);
      },
    }),

    /** POST /user/enterprise-key/shuffle: new key value. Fails with `license.key-not-assigned`. */
    shuffleEnterpriseKey: build.mutation<User, void>({
      query: () => ({ url: '/user/enterprise-key/shuffle', method: 'POST' }),
      transformResponse: (response: ApiEnvelope<User>) => unwrapData(response),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        await writeMeOnSuccess(dispatch, queryFulfilled);
      },
    }),

    /**
     * DELETE /auth/account (not super admins). On success the session ends
     * (`logoutUser`: cookies cleared, API cache reset); the caller navigates away.
     */
    deleteAccount: build.mutation<MessageResult, void>({
      query: () => ({ url: '/auth/account', method: 'DELETE' }),
      transformResponse: (response: ApiMessageEnvelope) => unwrapMessage(response),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          dispatch(logoutUser());
        } catch {
          // Session unchanged.
        }
      },
    }),

    /** POST /auth/resend-verification (public). Fails with `auth.already-verified`. */
    resendVerification: build.mutation<MessageResult, EmailRequest>({
      query: (body) => ({ url: '/auth/resend-verification', method: 'POST', data: body }),
      transformResponse: (response: ApiMessageEnvelope) => unwrapMessage(response),
    }),

    /**
     * POST /auth/verify-email (public): approves the account and returns it.
     * The session token still carries the old status, so a signed-in user must sign in again.
     */
    verifyEmail: build.mutation<User, VerifyEmailRequest>({
      query: (body) => ({ url: '/auth/verify-email', method: 'POST', data: body }),
      transformResponse: (response: ApiEnvelope<User>) => unwrapData(response),
    }),

    /** POST /auth/forgot-password (public). Always succeeds when the email is valid. */
    forgotPassword: build.mutation<MessageResult, EmailRequest>({
      query: (body) => ({ url: '/auth/forgot-password', method: 'POST', data: body }),
      transformResponse: (response: ApiMessageEnvelope) => unwrapMessage(response),
    }),

    /**
     * POST /auth/reset-password (public), new password encrypted. Fails with
     * `auth.invalid-reset-token`, `auth.weak-password` or `auth.unreadable-password`.
     */
    resetPassword: build.mutation<MessageResult, ResetPasswordRequest>({
      async queryFn({ token, newPassword }, _api, _extraOptions, baseQuery) {
        let encrypted: string[];
        try {
          encrypted = await encryptPasswords([newPassword]);
        } catch {
          return { error: ENCRYPTION_ERROR };
        }
        return sendMessageRequest(baseQuery, {
          url: '/auth/reset-password',
          method: 'POST',
          data: { token, newPassword: encrypted[0] },
        });
      },
    }),
  }),
  overrideExisting: false,
});

/** The password could not be encrypted (usually the public key could not be fetched). */
const ENCRYPTION_ERROR: ApiError = {
  status: 'FETCH_ERROR',
  data: {
    success: false,
    message: 'Could not encrypt your password. Reload the page and try again.',
  },
};

/** Sends a request whose success body is `{ success, message }` and unwraps the message. */
async function sendMessageRequest(
  baseQuery: (args: AxiosBaseQueryArgs) => unknown,
  args: AxiosBaseQueryArgs
): Promise<{ data: MessageResult } | { error: ApiError }> {
  const result = (await baseQuery(args)) as { data?: unknown; error?: ApiError };
  if (result.error) {
    return { error: result.error };
  }
  return { data: unwrapMessage(result.data as ApiMessageEnvelope) };
}

/** After a mutation that returns the user: update authSlice and the `getMe` cache. */
async function writeMeOnSuccess(
  dispatch: (action: any) => any,
  queryFulfilled: Promise<{ data: User }>
): Promise<void> {
  try {
    const { data } = await queryFulfilled;
    dispatch(setUser(data));
    dispatch(accountApi.util.updateQueryData('getMe', undefined, () => data));
  } catch {
    // Nothing was patched.
  }
}

export const {
  useGetMeQuery,
  useLazyGetMeQuery,
  useGetMyWarningsQuery,
  useUpdateProfileMutation,
  useChangePasswordMutation,
  useRequestEnterpriseKeyMutation,
  useShuffleEnterpriseKeyMutation,
  useDeleteAccountMutation,
  useResendVerificationMutation,
  useVerifyEmailMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
} = accountApi;
