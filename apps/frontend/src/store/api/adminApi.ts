import { baseApi, LIST_ID } from './baseApi';
import { unwrapData, unwrapList, unwrapMessage } from './transform';
import type {
  AdminNotification,
  ApiEnvelope,
  ApiMessageEnvelope,
  DeleteUserResult,
  GetAdminUsersArg,
  MessageResult,
  SendWarningArg,
  UpdateRetentionPermissionArg,
  UpdateUserAppLimitArg,
  UpdateUserCronJobLimitArg,
  UpdateUserRoleArg,
  UpdateUserStatusArg,
  User,
  Warning,
} from './types';

/** Tag id of the "users waiting for approval" count. */
const PENDING_COUNT_ID = 'PENDING_COUNT';

type Dispatch = (action: unknown) => { undo: () => void };

/**
 * Super-admin console (`/admin/*`, SUPER_ADMIN only).
 *
 * Tags: `AdminUsers:LIST` (every `getAdminUsers` result),
 * `AdminUsers:PENDING_COUNT`, `AdminNotifications`.
 * User updates write the returned user into every cached list (and drop it
 * from a status-filtered list it no longer matches) instead of refetching.
 */
export const adminApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /** GET /admin/users?status=: every user (no password), newest first. */
    getAdminUsers: build.query<User[], GetAdminUsersArg | void>({
      query: (arg) => ({
        url: '/admin/users',
        params: arg?.status ? { status: arg.status } : undefined,
      }),
      serializeQueryArgs: ({ queryArgs }) => `getAdminUsers(${queryArgs?.status ?? 'ALL'})`,
      transformResponse: (response: ApiEnvelope<User[]>) => unwrapList(response),
      providesTags: [{ type: 'AdminUsers', id: LIST_ID }],
    }),

    /** Number of users with status PENDING (dashboard badge). Same route, counted client side. */
    getPendingUsersCount: build.query<number, void>({
      query: () => ({ url: '/admin/users', params: { status: 'PENDING' } }),
      transformResponse: (response: ApiEnvelope<User[]>) => unwrapList(response).length,
      providesTags: [{ type: 'AdminUsers', id: PENDING_COUNT_ID }],
    }),

    /** PATCH /admin/users/:id/status: approve / ban / set pending. Emails and pushes the user. */
    updateUserStatus: build.mutation<User, UpdateUserStatusArg>({
      query: ({ userId, status }) => ({
        url: `/admin/users/${userId}/status`,
        method: 'PATCH',
        data: { status },
      }),
      transformResponse: (response: ApiEnvelope<User>) => unwrapData(response),
      async onQueryStarted(_arg, api) {
        await writeUserOnSuccess(api);
      },
      // The user may now belong to another status-filtered list, and the pending count moves.
      invalidatesTags: (_result, error) =>
        error
          ? []
          : [
              { type: 'AdminUsers', id: LIST_ID },
              { type: 'AdminUsers', id: PENDING_COUNT_ID },
            ],
    }),

    /** PATCH /admin/users/:id/role: promote/demote (SUPER_ADMIN clears the app limit). */
    updateUserRole: build.mutation<User, UpdateUserRoleArg>({
      query: ({ userId, role }) => ({
        url: `/admin/users/${userId}/role`,
        method: 'PATCH',
        data: { role },
      }),
      transformResponse: (response: ApiEnvelope<User>) => unwrapData(response),
      async onQueryStarted(_arg, api) {
        await writeUserOnSuccess(api);
      },
    }),

    /** PATCH /admin/users/:id/app-limit (`null` = unlimited). Emails and pushes the user. */
    updateUserAppLimit: build.mutation<User, UpdateUserAppLimitArg>({
      query: ({ userId, appLimit }) => ({
        url: `/admin/users/${userId}/app-limit`,
        method: 'PATCH',
        data: { appLimit },
      }),
      transformResponse: (response: ApiEnvelope<User>) => unwrapData(response),
      async onQueryStarted(_arg, api) {
        await writeUserOnSuccess(api);
      },
    }),

    /** PATCH /admin/users/:id/cron-job-limit (`null` = unlimited). */
    updateUserCronJobLimit: build.mutation<User, UpdateUserCronJobLimitArg>({
      query: ({ userId, cronJobLimit }) => ({
        url: `/admin/users/${userId}/cron-job-limit`,
        method: 'PATCH',
        data: { cronJobLimit },
      }),
      transformResponse: (response: ApiEnvelope<User>) => unwrapData(response),
      async onQueryStarted(_arg, api) {
        await writeUserOnSuccess(api);
      },
    }),

    /** PATCH /admin/users/:id/retention-permission. Optimistic, rolled back on error. */
    updateUserRetentionPermission: build.mutation<User, UpdateRetentionPermissionArg>({
      query: ({ userId, canManageRetention }) => ({
        url: `/admin/users/${userId}/retention-permission`,
        method: 'PATCH',
        data: { canManageRetention },
      }),
      transformResponse: (response: ApiEnvelope<User>) => unwrapData(response),
      async onQueryStarted({ userId, canManageRetention }, api) {
        const patches = patchUserInLists(api, userId, (user) => {
          user.can_manage_retention = canManageRetention;
        });
        try {
          await writeUserOnSuccess(api, true);
        } catch {
          patches.forEach((p) => p.undo());
        }
      },
    }),

    /** POST /admin/users/:id/warn: stores, emails and pushes a warning. */
    sendWarning: build.mutation<Warning, SendWarningArg>({
      query: ({ userId, message }) => ({
        url: `/admin/users/${userId}/warn`,
        method: 'POST',
        data: { message },
      }),
      transformResponse: (response: ApiEnvelope<Warning>) => unwrapData(response),
    }),

    /** DELETE /admin/users/:id: deletes the user and their apps (not super admins). */
    deleteUser: build.mutation<DeleteUserResult & MessageResult, number>({
      query: (userId) => ({ url: `/admin/users/${userId}`, method: 'DELETE' }),
      transformResponse: (response: ApiEnvelope<DeleteUserResult>) => ({
        deletedAppsCount: response?.data?.deletedAppsCount ?? 0,
        message: response?.message ?? '',
      }),
      async onQueryStarted(userId, api) {
        try {
          await api.queryFulfilled;
          for (const args of cachedUserListArgs(api.getState)) {
            api.dispatch(
              adminApi.util.updateQueryData('getAdminUsers', args, (draft) =>
                draft.filter((u) => u.id !== userId)
              )
            );
          }
        } catch {
          // Nothing was patched.
        }
      },
      // A super admin may be viewing that user's apps.
      invalidatesTags: (_result, error) =>
        error
          ? []
          : [
              { type: 'AdminUsers', id: PENDING_COUNT_ID },
              { type: 'AppList', id: LIST_ID },
            ],
    }),

    /** DELETE /admin/devices: unregisters every device of every app, system wide. */
    unregisterAllSystemDevices: build.mutation<MessageResult, void>({
      query: () => ({ url: '/admin/devices', method: 'DELETE' }),
      transformResponse: (response: ApiMessageEnvelope) => unwrapMessage(response),
      // Every subscriber list and every app's device_count.
      invalidatesTags: (_result, error) => (error ? [] : ['Subscribers', 'Topics', 'App']),
    }),

    /** POST /admin/users/:id/enterprise-key: issues a licence key (cloud only, 403 self-hosted). */
    approveEnterpriseKey: build.mutation<User, number>({
      query: (userId) => ({ url: `/admin/users/${userId}/enterprise-key`, method: 'POST' }),
      transformResponse: (response: ApiEnvelope<User>) => unwrapData(response),
      async onQueryStarted(_arg, api) {
        await writeUserOnSuccess(api);
      },
    }),

    /** DELETE /admin/users/:id/enterprise-key: revokes the licence key. */
    revokeEnterpriseKey: build.mutation<User, number>({
      query: (userId) => ({ url: `/admin/users/${userId}/enterprise-key`, method: 'DELETE' }),
      transformResponse: (response: ApiEnvelope<User>) => unwrapData(response),
      async onQueryStarted(_arg, api) {
        await writeUserOnSuccess(api);
      },
    }),

    /** GET /admin/notifications: the last 20 pushes sent through the internal app, decrypted. */
    getAdminNotifications: build.query<AdminNotification[], void>({
      query: () => '/admin/notifications',
      transformResponse: (response: ApiEnvelope<AdminNotification[]>) => unwrapList(response),
      providesTags: ['AdminNotifications'],
    }),
  }),
  overrideExisting: false,
});

interface LifecycleApi {
  dispatch: unknown;
  getState: () => unknown;
  queryFulfilled: Promise<{ data: User }>;
}

/** Args of every `getAdminUsers` entry currently in the cache. */
function cachedUserListArgs(getState: () => unknown): (GetAdminUsersArg | void)[] {
  const state = getState() as Parameters<typeof adminApi.util.selectCachedArgsForQuery>[0];
  return adminApi.util.selectCachedArgsForQuery(state, 'getAdminUsers');
}

/** Applies `recipe` to the user in every cached list; returns the patches for undo. */
function patchUserInLists(
  api: Pick<LifecycleApi, 'dispatch' | 'getState'>,
  userId: number,
  recipe: (user: User) => void
): { undo: () => void }[] {
  const dispatch = api.dispatch as Dispatch;
  return cachedUserListArgs(api.getState).map((args) =>
    dispatch(
      adminApi.util.updateQueryData('getAdminUsers', args, (draft) => {
        const user = draft.find((u) => u.id === userId);
        if (user) {
          recipe(user);
        }
      })
    )
  );
}

/**
 * Waits for the mutation, then replaces the user in every cached list with the
 * server's copy, dropping it from status-filtered lists it no longer matches.
 * With `rethrow`, a failed mutation rejects so the caller can roll back.
 */
async function writeUserOnSuccess(api: LifecycleApi, rethrow = false): Promise<void> {
  let saved: User;
  try {
    ({ data: saved } = await api.queryFulfilled);
  } catch (error) {
    if (rethrow) {
      throw error;
    }
    return;
  }
  const dispatch = api.dispatch as Dispatch;
  for (const args of cachedUserListArgs(api.getState)) {
    dispatch(
      adminApi.util.updateQueryData('getAdminUsers', args, (draft) => {
        const index = draft.findIndex((u) => u.id === saved.id);
        if (index === -1) {
          return;
        }
        if (args?.status && saved.status !== args.status) {
          draft.splice(index, 1);
        } else {
          draft[index] = saved;
        }
      })
    );
  }
}

export const {
  useGetAdminUsersQuery,
  useGetPendingUsersCountQuery,
  useUpdateUserStatusMutation,
  useUpdateUserRoleMutation,
  useUpdateUserAppLimitMutation,
  useUpdateUserCronJobLimitMutation,
  useUpdateUserRetentionPermissionMutation,
  useSendWarningMutation,
  useDeleteUserMutation,
  useUnregisterAllSystemDevicesMutation,
  useApproveEnterpriseKeyMutation,
  useRevokeEnterpriseKeyMutation,
  useGetAdminNotificationsQuery,
} = adminApi;
