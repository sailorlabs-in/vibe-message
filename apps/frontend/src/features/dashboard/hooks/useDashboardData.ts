import { useEffect, useMemo, useState } from 'react';
import ApiRequest from '@/utils/ApiRequest';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { fetchApps } from '@/store/slices/appsSlice';
import type { App, AppWithStats, Warning } from '@/types';
import type { CronJob } from '@/features/cron-jobs/types';
import { cronJobService } from '@/features/cron-jobs/utils/cronJobService';

/** Per-app counts come from GET /apps/:id; cap the fan-out for users with many apps. */
export const STATS_APP_CAP = 25;

export interface AppCounts {
  devices: number;
  notifications: number;
}

export interface DashboardData {
  apps: App[];
  appsLoaded: boolean;
  /** Counts per public app id, for the newest STATS_APP_CAP apps. Null while loading. */
  counts: Record<string, AppCounts> | null;
  totals: AppCounts | null;
  /** Null while loading or when the request failed. */
  cronJobs: CronJob[] | null;
  cronJobsFailed: boolean;
  warnings: Warning[];
  /** Super admins only: users waiting for approval. Null when not loaded. */
  pendingUsers: number | null;
}

const byNewest = (a: App, b: App) =>
  new Date(b.created_at).getTime() - new Date(a.created_at).getTime();

export function useDashboardData(isSuperAdmin: boolean): DashboardData {
  const dispatch = useAppDispatch();
  const rawApps = useAppSelector((state) => state.apps.apps);
  const [appsLoaded, setAppsLoaded] = useState(false);
  const [counts, setCounts] = useState<Record<string, AppCounts> | null>(null);
  const [cronJobs, setCronJobs] = useState<CronJob[] | null>(null);
  const [cronJobsFailed, setCronJobsFailed] = useState(false);
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const [pendingUsers, setPendingUsers] = useState<number | null>(null);

  const apps = useMemo(
    () => (Array.isArray(rawApps) ? [...rawApps].sort(byNewest) : []),
    [rawApps]
  );

  useEffect(() => {
    let alive = true;
    // `alive` drops results of a request superseded by a re-run of this effect.
    dispatch(fetchApps()).then(() => alive && setAppsLoaded(true));

    cronJobService
      .getCronJobs()
      .then((jobs) => alive && setCronJobs(Array.isArray(jobs) ? jobs : []))
      .catch(() => alive && setCronJobsFailed(true));

    ApiRequest('/apps/user/warnings', 'get')
      .then((res) => alive && setWarnings(Array.isArray(res?.data) ? res.data : []))
      .catch(() => undefined);

    if (isSuperAdmin) {
      ApiRequest('/admin/users?status=PENDING', 'get')
        .then((res) => alive && setPendingUsers(Array.isArray(res?.data) ? res.data.length : 0))
        .catch(() => undefined);
    }

    return () => {
      alive = false;
    };
  }, [dispatch, isSuperAdmin]);

  // Device and notification counts for the newest apps.
  const statsKey = apps
    .slice(0, STATS_APP_CAP)
    .map((a) => a.public_app_id)
    .join(',');

  useEffect(() => {
    if (!appsLoaded) {
      return;
    }
    const ids = statsKey ? statsKey.split(',') : [];
    if (ids.length === 0) {
      setCounts({});
      return;
    }
    let alive = true;
    Promise.allSettled(ids.map((id) => ApiRequest(`/apps/${id}`, 'get'))).then((results) => {
      if (!alive) {
        return;
      }
      const next: Record<string, AppCounts> = {};
      results.forEach((r, i) => {
        if (r.status === 'fulfilled' && r.value?.data) {
          const app = r.value.data as AppWithStats;
          next[ids[i]] = {
            devices: Number(app.device_count) || 0,
            notifications: Number(app.notification_count) || 0,
          };
        }
      });
      setCounts(next);
    });
    return () => {
      alive = false;
    };
  }, [appsLoaded, statsKey]);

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

  return {
    apps,
    appsLoaded,
    counts,
    totals,
    cronJobs,
    cronJobsFailed,
    warnings,
    pendingUsers,
  };
}
