# RTK Query API layer

All dashboard data goes through one RTK Query API (`baseApi`, reducer at `state.api`). Import hooks, helpers and types from `@/store/api`.

| File                  | Covers                                                                                   |
| --------------------- | ---------------------------------------------------------------------------------------- |
| `baseQuery.ts`        | `axiosBaseQuery` on the shared axios instance (`@/utils/api`), `ApiError`, error helpers |
| `baseApi.ts`          | `createApi`, cache defaults (`CACHE_TIME`), tag types                                    |
| `types.ts`            | request/response types of every endpoint                                                 |
| `appsApi.ts`          | apps (incl. delivery rules), members, subscribers, topics                                |
| `notificationsApi.ts` | send push, history, scheduled, delivery logs, payload preview, delete/cancel             |
| `dripApi.ts`          | drip campaign get/save                                                                   |
| `cronJobsApi.ts`      | HTTP cron jobs, toggle, run now, logs                                                    |
| `adminApi.ts`         | super-admin user management, system-wide device wipe, admin notifications                |
| `accountApi.ts`       | own profile, password, enterprise key, warnings, verify/resend/forgot/reset              |
| `systemApi.ts`        | system settings, public settings, internal app credentials, health                       |

The session (login, signup, logout, `getCurrentUser`) stays in `authSlice`; the session itself lives in httpOnly cookies. `changePassword` and `resetPassword` encrypt their password fields with `@/utils/passwordEncryption` before sending. Mutations that return the signed-in user dispatch `setUser`, and `store.ts` resets the whole API cache on login, signup, logout, account deletion and a failed `getCurrentUser`.

## Caching

- Default: **1 minute**. `keepUnusedDataFor: 60` keeps a result for 60 s after its last subscriber unmounts; `refetchOnMountOrArgChange: 60` refetches in the background when a screen mounts on data older than 60 s. Active queries also refetch when the browser reconnects.
- Per-endpoint overrides (`CACHE_TIME`): `SHORT` (15 s) for scheduled notifications, delivery logs, cron logs and health; `LONG` (600 s) for public settings, internal app credentials and payload previews.
- For live views pass `pollingInterval` (e.g. open delivery logs, the footer health dot with `HEALTH_POLL_MS`). Use `refetch()` for manual refresh buttons.
- Mutations are never cached.

## Adding an endpoint

1. Read the gateway controller (`apps/gateway/src/app/rest/controllers`) for the exact method, path, body and success shape.
2. Add request/response types to `types.ts`.
3. In the domain file, inside `injectEndpoints`, add `build.query` / `build.mutation`:
   - `query` returns `{ url, method?, data?, params?, timeout? }` (or a URL string for GETs). URLs are relative to the API base (`/apps/...`, never `/api/...`).
   - `transformResponse` unwraps the envelope with `unwrapData` / `unwrapList` / `unwrapMessage`.
   - Queries declare `providesTags`; mutations `invalidatesTags` (return `[]` on error) or patch the cache in `onQueryStarted` with `updateQueryData` (undo on error for optimistic updates).
4. Export the generated hook from the domain file (`index.ts` re-exports everything).

## Tags

| Tag                                           | Provided by                                           | Invalidated / patched by                                                                                                                                 |
| --------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AppList:LIST`                                | `getApps`                                             | `createApp`, `deleteUser` (invalidate); `updateApp`, `rotateAppSecret`, `deleteApp` (patch)                                                              |
| `App:<publicId>`                              | `getApp`                                              | `unregisterAppDevices`, `clearAppNotifications`, `sendPush`, `deleteNotification`, `unregisterAllSystemDevices`; `updateApp` / `rotateAppSecret` (patch) |
| `Members:<publicId>`                          | `getAppMembers`                                       | `shareApp`; `updateMemberRole`, `removeMember` (optimistic patch)                                                                                        |
| `Subscribers:<publicId>`                      | `getAppSubscribers`                                   | `unregisterAppDevices`, `unregisterAllSystemDevices`                                                                                                     |
| `Topics:<publicId>`                           | `getAppTopics`                                        | `unregisterAppDevices`, `unregisterAllSystemDevices`                                                                                                     |
| `Notifications:<publicId>`                    | `getNotificationHistory`, `getScheduledNotifications` | `sendPush`, `clearAppNotifications`, `cancelNotification` (optimistic `cancelled_at` + refetch); `deleteNotification` (optimistic patch)                 |
| `NotificationLogs:<publicId>[:<nid>]`         | `getNotificationLogs`                                 | `clearAppNotifications`                                                                                                                                  |
| `NotificationPayload:<publicId>:<nid>`        | `getNotificationPayload`                              | none (immutable)                                                                                                                                         |
| `Drip:<publicId>`                             | `getDripCampaign`                                     | `saveDripCampaign` (writes the saved campaign into the cache)                                                                                            |
| `CronJob:LIST`, `CronJob:<id>`                | `getCronJobs`, `getCronJob`                           | `createCronJob`; `updateCronJob`, `toggleCronJob` (optimistic), `deleteCronJob` (optimistic) patch                                                       |
| `CronJobLogs:<id>`                            | `getCronJobLogs`                                      | `runCronJobNow`                                                                                                                                          |
| `AdminUsers:LIST`, `AdminUsers:PENDING_COUNT` | `getAdminUsers`, `getPendingUsersCount`               | `updateUserStatus`, `deleteUser`; other user updates patch the lists (`updateUserRetentionPermission` optimistic)                                        |
| `AdminNotifications`                          | `getAdminNotifications`                               | none                                                                                                                                                     |
| `Me`                                          | `getMe`                                               | `updateProfile`, `requestEnterpriseKey`, `shuffleEnterpriseKey` (patch + `setUser`)                                                                      |
| `Warnings`                                    | `getMyWarnings`                                       | none (sent by a super admin)                                                                                                                             |
| `SystemSettings`, `PublicSettings`            | `getSystemSettings`, `getPublicSettings`              | `updateSystemSettings`                                                                                                                                   |
| `InternalApp`, `Health`                       | `getInternalAppCredentials`, `getHealth`              | none                                                                                                                                                     |

## Errors

Every endpoint fails with `ApiError`: `{ status, data: { message, errorCode?, errors?, correlationId? } }`. `status` is the HTTP status, or `FETCH_ERROR` / `TIMEOUT_ERROR` / `CANCELLED`.

```tsx
const [createApp, { isLoading }] = useCreateAppMutation();

try {
  await createApp({ name }).unwrap();
} catch (error) {
  if (isCancelledError(error)) return;
  if (getApiErrorCode(error) === 'app.limit-reached') {
    // branch on the code, never on the message text
  }
  toast.error(getApiErrorMessage(error, 'Failed to create app'));
}
```

`getApiFieldErrors(error)` maps `common.validation-error` details to `{ [field]: message }`. A 401 is handled globally by the axios instance: it calls `POST /auth/refresh` once (shared by concurrent 401s) and retries the request; if the refresh fails it fires `vm:session-expired`, the user is cleared and `ProtectedRoute` sends them to `/login`. Public pages never redirect.
