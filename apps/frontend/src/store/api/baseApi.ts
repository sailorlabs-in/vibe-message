import { createApi } from '@reduxjs/toolkit/query/react';
import { axiosBaseQuery } from './baseQuery';

/**
 * Root RTK Query API. Domain files (`appsApi.ts`, `cronJobsApi.ts`, ...) add
 * their endpoints with `baseApi.injectEndpoints`, so there is one cache, one
 * reducer (`state.api`) and one middleware for the whole dashboard.
 *
 * Default caching: 1 minute
 * - `keepUnusedDataFor: 60`: a cached result stays in memory for 60 s after
 *   the last component using it unmounts; mounting again within that window
 *   reuses it without a request.
 * - `refetchOnMountOrArgChange: 60`: when a component mounts (or its arg
 *   changes) and the cached data is older than 60 s, it is refetched in the
 *   background (the old data stays visible meanwhile).
 * - `refetchOnReconnect: true`: active queries refetch when the browser comes
 *   back online (needs `setupListeners`, done in `store.ts`).
 * - Mutations are never cached. Each one invalidates or patches exactly the
 *   tags it changes (see the tag map in `README.md`).
 *
 * Endpoints override `keepUnusedDataFor` where 60 s is wrong (see
 * `CACHE_TIME`): delivery logs and scheduled lists change quickly, public
 * settings and payload previews almost never change.
 *
 * The cache is cleared on every session change (login, signup, logout,
 * account deletion) by the listener middleware in `store.ts`.
 */

/** Cache lifetimes in seconds. */
export const CACHE_TIME = {
  /** Fast-changing data: delivery logs, scheduled pushes, cron run logs, health. */
  SHORT: 15,
  /** Default for everything else. */
  DEFAULT: 60,
  /** Data that rarely changes: public settings, internal app credentials, payload previews. */
  LONG: 600,
} as const;

export const TAG_TYPES = [
  'App',
  'AppList',
  'Members',
  'Subscribers',
  'Topics',
  'Notifications',
  'NotificationLogs',
  'NotificationPayload',
  'Drip',
  'CronJob',
  'CronJobLogs',
  'AdminUsers',
  'AdminNotifications',
  'Warnings',
  'Me',
  'SystemSettings',
  'PublicSettings',
  'InternalApp',
  'Health',
] as const;

export type TagType = (typeof TAG_TYPES)[number];

/** Id used for "the whole list" tags, e.g. `{ type: 'CronJob', id: LIST_ID }`. */
export const LIST_ID = 'LIST';

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: axiosBaseQuery,
  tagTypes: TAG_TYPES,
  keepUnusedDataFor: CACHE_TIME.DEFAULT,
  refetchOnMountOrArgChange: CACHE_TIME.DEFAULT,
  refetchOnReconnect: true,
  refetchOnFocus: false,
  endpoints: () => ({}),
});
