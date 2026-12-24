import { baseApi, LIST_ID } from './baseApi';
import { unwrapData, unwrapList, unwrapMessage } from './transform';
import type {
  ApiEnvelope,
  ApiMessageEnvelope,
  App,
  AppMember,
  AppTopic,
  AppWithStats,
  CreateAppRequest,
  GetAppsArg,
  MessageResult,
  RemoveMemberArg,
  ShareAppArg,
  Subscriber,
  UpdateAppArg,
  UpdateMemberRoleArg,
} from './types';

/** Fields of an app that the list and detail caches both hold. */
type AppFields = Partial<App>;

/**
 * Apps, members and subscribers (`/apps/*`).
 *
 * Tags: `AppList` (every `getApps` result), `App:<publicId>` (detail with
 * stats), `Members:<publicId>`, `Subscribers:<publicId>`, `Topics:<publicId>`.
 */
export const appsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /** GET /apps (`?userId=` lets a super admin list another user's apps). Newest first. */
    getApps: build.query<App[], GetAppsArg | void>({
      query: (arg) => ({
        url: '/apps',
        params: arg?.userId ? { userId: arg.userId } : undefined,
      }),
      serializeQueryArgs: ({ queryArgs }) => `getApps(${queryArgs?.userId ?? 'me'})`,
      transformResponse: (response: ApiEnvelope<App[]>) => unwrapList(response),
      // Lists are patched in place by updateApp / rotateAppSecret / deleteApp, so they
      // carry only the list tag (per-app invalidations do not refetch every list).
      providesTags: [{ type: 'AppList', id: LIST_ID }],
    }),

    /** GET /apps/:id: app with `device_count`, `notification_count` and `currentUserRole`. */
    getApp: build.query<AppWithStats, string>({
      query: (id) => `/apps/${encodeURIComponent(id)}`,
      transformResponse: (response: ApiEnvelope<AppWithStats>) => {
        const app = unwrapData(response);
        return {
          ...app,
          device_count: Number(app.device_count) || 0,
          notification_count: Number(app.notification_count) || 0,
        };
      },
      providesTags: (_result, _error, id) => [{ type: 'App', id }],
    }),

    /** POST /apps. Fails with `app.limit-reached` when the user is at their app limit. */
    createApp: build.mutation<App, CreateAppRequest>({
      query: (body) => ({ url: '/apps', method: 'POST', data: body }),
      transformResponse: (response: ApiEnvelope<App>) => unwrapData(response),
      invalidatesTags: [{ type: 'AppList', id: LIST_ID }],
    }),

    /**
     * PATCH /apps/:id. Optimistic: the change shows at once in the detail and
     * list caches, then the server's row replaces it, or it is rolled back.
     */
    updateApp: build.mutation<App, UpdateAppArg>({
      query: ({ id, data }) => ({
        url: `/apps/${encodeURIComponent(id)}`,
        method: 'PATCH',
        data,
      }),
      transformResponse: (response: ApiEnvelope<App>) => unwrapData(response),
      async onQueryStarted({ id, data }, { dispatch, getState, queryFulfilled }) {
        const patches = patchAppInCaches(dispatch, getState, id, data as AppFields);
        try {
          const { data: saved } = await queryFulfilled;
          patchAppInCaches(dispatch, getState, id, saved);
        } catch {
          patches.forEach((p) => p.undo());
        }
      },
    }),

    /** POST /apps/:id/rotate-secret (owner only). Writes the new secret into the caches. */
    rotateAppSecret: build.mutation<App, string>({
      query: (id) => ({ url: `/apps/${encodeURIComponent(id)}/rotate-secret`, method: 'POST' }),
      transformResponse: (response: ApiEnvelope<App>) => unwrapData(response),
      async onQueryStarted(id, { dispatch, getState, queryFulfilled }) {
        try {
          const { data: saved } = await queryFulfilled;
          patchAppInCaches(dispatch, getState, id, saved);
        } catch {
          // Nothing was patched.
        }
      },
    }),

    /** DELETE /apps/:id (owner only). Removes it from the lists; the detail cache is left to expire. */
    deleteApp: build.mutation<MessageResult, string>({
      query: (id) => ({ url: `/apps/${encodeURIComponent(id)}`, method: 'DELETE' }),
      transformResponse: (response: ApiMessageEnvelope) => unwrapMessage(response),
      async onQueryStarted(id, { dispatch, getState, queryFulfilled }) {
        try {
          await queryFulfilled;
          for (const args of cachedAppListArgs(getState)) {
            dispatch(
              appsApi.util.updateQueryData('getApps', args, (draft) =>
                draft.filter((app) => app.public_app_id !== id)
              )
            );
          }
        } catch {
          // Nothing was patched.
        }
      },
    }),

    /** DELETE /apps/:id/subscribers: unregisters every device of the app (not viewers). */
    unregisterAppDevices: build.mutation<MessageResult, string>({
      query: (id) => ({ url: `/apps/${encodeURIComponent(id)}/subscribers`, method: 'DELETE' }),
      transformResponse: (response: ApiMessageEnvelope) => unwrapMessage(response),
      invalidatesTags: (_result, error, id) =>
        error
          ? []
          : [
              { type: 'Subscribers', id },
              { type: 'Topics', id },
              { type: 'App', id },
            ],
    }),

    /** DELETE /apps/:id/notifications: clears the whole history (not viewers). */
    clearAppNotifications: build.mutation<MessageResult, string>({
      query: (id) => ({ url: `/apps/${encodeURIComponent(id)}/notifications`, method: 'DELETE' }),
      transformResponse: (response: ApiMessageEnvelope) => unwrapMessage(response),
      invalidatesTags: (_result, error, id) =>
        error
          ? []
          : [
              { type: 'Notifications', id },
              { type: 'NotificationLogs', id },
              { type: 'App', id },
            ],
    }),

    /** GET /apps/:id/members: the owner first, then shared members. */
    getAppMembers: build.query<AppMember[], string>({
      query: (id) => `/apps/${encodeURIComponent(id)}/members`,
      transformResponse: (response: ApiEnvelope<AppMember[]>) => unwrapList(response),
      providesTags: (_result, _error, id) => [{ type: 'Members', id }],
    }),

    /** POST /apps/:id/members (owner only). Emails the new member. */
    shareApp: build.mutation<AppMember, ShareAppArg>({
      query: ({ appId, email, role }) => ({
        url: `/apps/${encodeURIComponent(appId)}/members`,
        method: 'POST',
        data: { email, role },
      }),
      transformResponse: (response: ApiEnvelope<AppMember>) => unwrapData(response),
      invalidatesTags: (_result, error, { appId }) =>
        error ? [] : [{ type: 'Members', id: appId }],
    }),

    /** PATCH /apps/:id/members/:userId (owner only). Optimistic, rolled back on error. */
    updateMemberRole: build.mutation<void, UpdateMemberRoleArg>({
      query: ({ appId, userId, role }) => ({
        url: `/apps/${encodeURIComponent(appId)}/members/${userId}`,
        method: 'PATCH',
        data: { role },
      }),
      transformResponse: () => undefined,
      async onQueryStarted({ appId, userId, role }, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          appsApi.util.updateQueryData('getAppMembers', appId, (draft) => {
            const member = draft.find((m) => m.id === userId);
            if (member) {
              member.role = role;
            }
          })
        );
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      },
    }),

    /** DELETE /apps/:id/members/:userId (owner only). Optimistic, rolled back on error. */
    removeMember: build.mutation<void, RemoveMemberArg>({
      query: ({ appId, userId }) => ({
        url: `/apps/${encodeURIComponent(appId)}/members/${userId}`,
        method: 'DELETE',
      }),
      transformResponse: () => undefined,
      async onQueryStarted({ appId, userId }, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          appsApi.util.updateQueryData('getAppMembers', appId, (draft) =>
            draft.filter((m) => m.id !== userId)
          )
        );
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      },
    }),

    /** GET /apps/:id/subscribers: active devices of the app. */
    getAppSubscribers: build.query<Subscriber[], string>({
      query: (id) => `/apps/${encodeURIComponent(id)}/subscribers`,
      transformResponse: (response: ApiEnvelope<Subscriber[]>) => unwrapList(response),
      providesTags: (_result, _error, id) => [{ type: 'Subscribers', id }],
    }),

    /** GET /apps/:id/topics: every topic of the app with its device count (any member). */
    getAppTopics: build.query<AppTopic[], string>({
      query: (id) => `/apps/${encodeURIComponent(id)}/topics`,
      transformResponse: (response: ApiEnvelope<AppTopic[]>) =>
        unwrapList(response).map((t) => ({ ...t, deviceCount: Number(t.deviceCount) || 0 })),
      providesTags: (_result, _error, id) => [{ type: 'Topics', id }],
    }),
  }),
  overrideExisting: false,
});

/** Args of every `getApps` entry currently in the cache. */
function cachedAppListArgs(getState: () => unknown): (GetAppsArg | void)[] {
  const state = getState() as Parameters<typeof appsApi.util.selectCachedArgsForQuery>[0];
  return appsApi.util.selectCachedArgsForQuery(state, 'getApps');
}

/**
 * Merges `fields` into the app's detail cache and into every cached app list
 * that contains it. Returns the patches so the caller can undo them.
 */
function patchAppInCaches(
  dispatch: (action: any) => any,
  getState: () => unknown,
  publicId: string,
  fields: AppFields
): { undo: () => void }[] {
  const patches: { undo: () => void }[] = [];
  // Never let a patch move the cache entry to another app.
  const { public_app_id: _ignored, ...safeFields } = fields;

  patches.push(
    dispatch(
      appsApi.util.updateQueryData('getApp', publicId, (draft) => {
        Object.assign(draft, safeFields);
      })
    )
  );

  for (const args of cachedAppListArgs(getState)) {
    patches.push(
      dispatch(
        appsApi.util.updateQueryData('getApps', args, (draft) => {
          const app = draft.find((a) => a.public_app_id === publicId);
          if (app) {
            Object.assign(app, safeFields);
          }
        })
      )
    );
  }
  return patches;
}

export const {
  useGetAppsQuery,
  useLazyGetAppsQuery,
  useGetAppQuery,
  useLazyGetAppQuery,
  useCreateAppMutation,
  useUpdateAppMutation,
  useRotateAppSecretMutation,
  useDeleteAppMutation,
  useUnregisterAppDevicesMutation,
  useClearAppNotificationsMutation,
  useGetAppMembersQuery,
  useShareAppMutation,
  useUpdateMemberRoleMutation,
  useRemoveMemberMutation,
  useGetAppSubscribersQuery,
  useGetAppTopicsQuery,
} = appsApi;
