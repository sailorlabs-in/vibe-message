import React from 'react';
import { Badge } from '@/components/ui';
import type { CronJob, CronJobLog } from '@/features/cron-jobs/types';

/** "12 Mar, 14:05:09": compact and unambiguous for run tables. */
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/** "just now", "5 min ago", "3 h ago", then a date. */
export function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) {
    return 'just now';
  }
  if (min < 60) {
    return `${min} min ago`;
  }
  const h = Math.round(min / 60);
  if (h < 24) {
    return `${h} h ago`;
  }
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** The HTTP outcome of one run: green with the status code, red with the code or "Timeout". */
export const RunResultBadge: React.FC<{
  status: CronJobLog['status'] | CronJob['last_status'];
  statusCode: number | null;
}> = ({ status, statusCode }) => {
  if (status === 'SUCCESS') {
    return (
      <Badge tone="ok" dot>
        <span className="tabular font-mono">{statusCode || 200}</span>
      </Badge>
    );
  }
  return (
    <Badge tone="bad" dot>
      {statusCode && statusCode > 0 ? (
        <span className="tabular font-mono">{statusCode}</span>
      ) : (
        'Timeout or error'
      )}
    </Badge>
  );
};

/** Whether a job is scheduled: active (green), paused (amber) or failing (red). */
export const JobStateBadge: React.FC<{ job: CronJob }> = ({ job }) => {
  if (!job.is_enabled) {
    return (
      <Badge tone="signal" dot>
        Paused
      </Badge>
    );
  }
  if (job.last_status === 'FAILURE') {
    return (
      <Badge tone="bad" dot>
        Failing
      </Badge>
    );
  }
  return (
    <Badge tone="ok" dot>
      Active
    </Badge>
  );
};
