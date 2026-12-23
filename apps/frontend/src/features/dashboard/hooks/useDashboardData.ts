import { useCallback, useEffect, useMemo } from 'react';
import { shallowEqual } from 'react-redux';
import { useAppDispatch, useAppSelector } from '@/store/store';
import {
  appsApi,
  CACHE_TIME,
  getApiErrorMessage,
  useGetAppsQuery,
  useGetCronJobsQuery,
  useGetMyWarningsQuery,
  useGetPendingUsersCountQuery,
  type App,
  type CronJob,
  type Warning,
} from '@/store/api';

/** Per-app counts come from GET /apps/:id; cap the fan-out for users with many apps. */
export const STATS_APP_CAP = 25;

export interface AppCounts {
  devices: number;
  notifications: number;
}

export interface DashboardData {
  apps: App[];
  /** True once the app list has arrived (cached or fresh). */
  appsLoaded: boolean;
  /** True when the app list could not be loaded and nothing is cached. */
  appsFailed: boolean;
  /** Counts per public app id, for the newest STATS_APP_CAP apps. Null while loading. */
  counts: Record<string, AppCounts> | null;
  totals: AppCounts | null;
  /** Null while loading or when the request failed. */
  cronJobs: CronJob[] | null;
  cronJobsFailed: boolean;
  warnings: Warning[];
  /** Super admins only: users waiting for approval. Null when not loaded. */
  pendingUsers: number | null;
  /** A background refetch of any dashboard query is in flight. */
  isFetching: boolean;
  /** Message for the first failed request (apps or cron jobs), or null. */
  error: string | null;
  /** Refetches every query that failed. */
  retry: () => void;
}

const byNewest = (a: App, b: App) =>
  new Date(b.created_at).getTime() - new Date(a.created_at).getTime();

/**
 * Everything the overview shows, from the RTK Query cache (60 s by default), so
 * coming back to the dashboard within a minute costs no requests.
 */
export function useDashboardData(isSuperAdmin: boolean): DashboardData {
  const dispatch = useAppDispatch();
  const appsQuery = useGetAppsQuery();
  const cronQuery = useGetCronJobsQuery();
  const warningsQuery = useGetMyWarningsQuery();
  const pendingQuery = useGetPendingUsersCountQuery(undefined, { skip: !isSuperAdmin });

  const apps = useMemo(
    () => (appsQuery.data ? [...appsQuery.data].sort(byNewest) : []),
    [appsQuery.data]
  );
  const appsLoaded = appsQuery.data !== undefined;
  const appsFailed = appsQuery.isError && !appsLoaded;

  // Device and notification counts for the newest apps: one cached GET /apps/:id each.
  const statsKey = apps
    .slice(0, STATS_APP_CAP)
    .map((a) => a.public_app_id)
    .join(',');
  const statIds = useMemo(() => (statsKey ? statsKey.split(',') : []), [statsKey]);

  useEffect(() => {
    if (!appsLoaded) {
      return;
    }
    // Same rule as the hooks: reuse a cached detail, refetch it when older than 60 s.
    const subscriptions = statIds.map((id) =>
      dispatch(appsApi.endpoints.getApp.initiate(id, { forceRefetch: CACHE_TIME.DEFAULT }))
    );
    return () => subscriptions.forEach((s) => s.unsubscribe());
  }, [dispatch, appsLoaded, statIds]);

  const statSelectors = useMemo(
    () => statIds.map((id) => appsApi.endpoints.getApp.select(id)),
    [statIds]
  );
  // Each memoized selector returns the same object until its entry changes.
  const statResults = useAppSelector(
    (state) => statSelectors.map((select) => select(state)),
    shallowEqual
  );

  const counts = useMemo(() => {
    if (!appsLoaded || statResults.some((r) => r.data === undefined && !r.isError)) {
      return null;
    }
    const next: Record<string, AppCounts> = {};
    statResults.forEach((r, i) => {
      if (r.data) {
        next[statIds[i]] = {
          devices: Number(r.data.device_count) || 0,
          notifications: Number(r.data.notification_count) || 0,
        };
      }
    });
    return next;
  }, [appsLoaded, statResults, statIds]);

  const totals = useMemo(() => {
    if (!counts) {
      return null;
    }
    return Object.values(counts).reduce<AppCounts>(
      (sum, c) => ({
        devices: sum.devices + c.devices,
        notifications: sum.notifications + c.notifications,
      }),
      { devices: 0, notifications: 0 }
    );
  }, [counts]);

  const cronJobsFailed = cronQuery.isError && cronQuery.data === undefined;

  const error = appsFailed
    ? getApiErrorMessage(appsQuery.error, 'Could not load your apps.')
    : cronJobsFailed
      ? getApiErrorMessage(cronQuery.error, 'Could not load your cron jobs.')
      : null;

  const { refetch: refetchApps } = appsQuery;
  const { refetch: refetchCron } = cronQuery;
  const retry = useCallback(() => {
    if (appsFailed) {
      refetchApps();
    }
    if (cronJobsFailed) {
      refetchCron();
    }
    statResults.forEach((r, i) => {
      if (r.isError) {
        dispatch(
          appsApi.endpoints.getApp.initiate(statIds[i], { subscribe: false, forceRefetch: true })
        );
      }
    });
  }, [appsFailed, cronJobsFailed, refetchApps, refetchCron, statResults, statIds, dispatch]);

  const isFetching =
    appsQuery.isFetching ||
    cronQuery.isFetching ||
    warningsQuery.isFetching ||
    (isSuperAdmin && pendingQuery.isFetching) ||
    statResults.some((r) => r.isLoading);

  return {
    apps,
    appsLoaded,
    appsFailed,
    counts,
    totals,
    cronJobs: cronQuery.data ?? null,
    cronJobsFailed,
    warnings: warningsQuery.data ?? [],
    pendingUsers: isSuperAdmin ? (pendingQuery.data ?? null) : null,
    isFetching,
    error,
    retry,
  };
}
