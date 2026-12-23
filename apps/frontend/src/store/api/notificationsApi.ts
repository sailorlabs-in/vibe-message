import { baseApi, CACHE_TIME } from './baseApi';
import { unwrapData, unwrapList, unwrapMessage } from './transform';
import type {
  ApiEnvelope,
  ApiMessageEnvelope,
  MessageResult,
  NotificationLogEntry,
  NotificationPayloadPreview,
  NotificationRecord,
  NotificationRef,
  SendPushArg,
  SendPushResult,
} from './types';

const notificationsUrl = (appId: string) => `/apps/${encodeURIComponent(appId)}/notifications`;

/**
 * Push composer, history, scheduled list, delivery logs and payload previews.
 *
 * Tags: `Notifications:<publicId>` (history + scheduled lists of the app),
 * `NotificationLogs:<publicId>` and `NotificationLogs:<publicId>:<nid>`,
 * `NotificationPayload:<publicId>:<nid>`.
 */
export const notificationsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /**
     * POST /apps/:id/push (not viewers). Sends now, or schedules when
     * `body.scheduledAt` is set. Refreshes the app's lists and its count.
     */
    sendPush: build.mutation<SendPushResult, SendPushArg>({
      query: ({ appId, body }) => ({
        url: `/apps/${encodeURIComponent(appId)}/push`,
        method: 'POST',
        data: body,
      }),
      transformResponse: (response: ApiEnvelope<SendPushResult>) => unwrapData(response),
      invalidatesTags: (_result, error, { appId }) =>
        error
          ? []
          : [
              { type: 'Notifications', id: appId },
              { type: 'App', id: appId },
            ],
    }),

    /** GET /apps/:id/notifications: sent notifications, newest first (max 100). */
    getNotificationHistory: build.query<NotificationRecord[], string>({
      query: (appId) => notificationsUrl(appId),
      transformResponse: (response: ApiEnvelope<NotificationRecord[]>) => unwrapList(response),
      providesTags: (_result, _error, appId) => [{ type: 'Notifications', id: appId }],
    }),

    /** GET /apps/:id/notifications?scheduled=true: future scheduled pushes, soonest first. */
    getScheduledNotifications: build.query<NotificationRecord[], string>({
      query: (appId) => ({ url: notificationsUrl(appId), params: { scheduled: 'true' } }),
      transformResponse: (response: ApiEnvelope<NotificationRecord[]>) => unwrapList(response),
      providesTags: (_result, _error, appId) => [{ type: 'Notifications', id: appId }],
      // Scheduled items move to history as they fire.
      keepUnusedDataFor: CACHE_TIME.SHORT,
    }),

    /**
     * GET /apps/:id/notifications/:nid/logs: one row per targeted device.
     * Statuses change as devices report delivery, so the cache is short; pass
     * `pollingInterval` while a detail view is open for live updates.
     */
    getNotificationLogs: build.query<NotificationLogEntry[], NotificationRef>({
      query: ({ appId, notificationId }) => `${notificationsUrl(appId)}/${notificationId}/logs`,
      transformResponse: (response: ApiEnvelope<NotificationLogEntry[]>) => unwrapList(response),
      providesTags: (_result, _error, { appId, notificationId }) => [
        { type: 'NotificationLogs', id: appId },
        { type: 'NotificationLogs', id: `${appId}:${notificationId}` },
      ],
      keepUnusedDataFor: CACHE_TIME.SHORT,
    }),

    /** GET /apps/:id/notifications/:nid/preview-payload: decrypted payload (immutable). */
    getNotificationPayload: build.query<NotificationPayloadPreview, NotificationRef>({
      query: ({ appId, notificationId }) =>
        `${notificationsUrl(appId)}/${notificationId}/preview-payload`,
      transformResponse: (response: ApiEnvelope<NotificationPayloadPreview>) =>
        unwrapData(response),
      providesTags: (_result, _error, { appId, notificationId }) => [
        { type: 'NotificationPayload', id: `${appId}:${notificationId}` },
      ],
      keepUnusedDataFor: CACHE_TIME.LONG,
    }),

    /**
     * DELETE /apps/:id/notifications/:nid (not viewers). Deletes a sent
     * notification or cancels a scheduled one. Optimistic: the row leaves the
     * history and scheduled lists at once and comes back if the call fails.
     */
    deleteNotification: build.mutation<MessageResult, NotificationRef>({
      query: ({ appId, notificationId }) => ({
        url: `${notificationsUrl(appId)}/${notificationId}`,
        method: 'DELETE',
      }),
      transformResponse: (response: ApiMessageEnvelope) => unwrapMessage(response),
      async onQueryStarted({ appId, notificationId }, { dispatch, queryFulfilled }) {
        const drop = (draft: NotificationRecord[]) => draft.filter((n) => n.id !== notificationId);
        const patches = [
          dispatch(notificationsApi.util.updateQueryData('getNotificationHistory', appId, drop)),
          dispatch(notificationsApi.util.updateQueryData('getScheduledNotifications', appId, drop)),
        ];
        try {
          await queryFulfilled;
        } catch {
          patches.forEach((p) => p.undo());
        }
      },
      // The app's notification_count changes.
      invalidatesTags: (_result, error, { appId }) => (error ? [] : [{ type: 'App', id: appId }]),
    }),
  }),
  overrideExisting: false,
});

export const {
  useSendPushMutation,
  useGetNotificationHistoryQuery,
  useGetScheduledNotificationsQuery,
  useGetNotificationLogsQuery,
  useGetNotificationPayloadQuery,
  useLazyGetNotificationPayloadQuery,
  useDeleteNotificationMutation,
} = notificationsApi;

/** Same mutation as `useDeleteNotificationMutation`; reads better on the Scheduled tab. */
export const useCancelScheduledNotificationMutation = useDeleteNotificationMutation;
