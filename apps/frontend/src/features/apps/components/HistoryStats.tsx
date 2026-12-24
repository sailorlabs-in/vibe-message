import React from 'react';
import type { NotificationLogEntry, NotificationStats, PushDeliveryOptions } from '@/store/api';
import { cn } from '@/utils/cn';

/** Human text for a SKIPPED log's reason (`notification_logs.error_message`). */
export const SKIP_REASON_LABEL: Record<string, string> = {
  DEVICE_MUTED: 'Muted by user',
  FREQUENCY_CAPPED: 'Frequency cap',
};

/** Totals computed from delivery logs (live), same shape as the API's `stats`. */
export function statsFromLogs(logs: NotificationLogEntry[]): NotificationStats {
  const s: NotificationStats = {
    total: logs.length,
    sent: 0,
    delivered: 0,
    failed: 0,
    skipped: 0,
    clicked: 0,
    dismissed: 0,
  };
  logs.forEach((l) => {
    if (l.status === 'SENT') {
      s.sent += 1;
    } else if (l.status === 'DELIVERED') {
      s.delivered += 1;
    } else if (l.status === 'FAILED') {
      s.failed += 1;
    } else if (l.status === 'SKIPPED') {
      s.skipped += 1;
    }
    if (l.clicked_at) {
      s.clicked += 1;
    }
    if (l.dismissed_at) {
      s.dismissed += 1;
    }
  });
  return s;
}

/** Click-through rate: clicked / delivered, or null before anything was delivered. */
export function clickThroughRate(stats: NotificationStats): number | null {
  return stats.delivered > 0 ? Math.min(1, stats.clicked / stats.delivered) : null;
}

export const formatRate = (rate: number | null) =>
  rate === null ? 'No data' : `${(rate * 100).toFixed(rate > 0 && rate < 0.1 ? 1 : 0)}%`;

/** What the "Information" cell of a delivery log says, and whether it is a failure. */
export function logInformation(log: NotificationLogEntry): {
  text: string;
  tone: 'bad' | 'muted' | 'ok';
} {
  if (log.status === 'SKIPPED') {
    const reason = log.error_message ?? '';
    return {
      text: `Skipped: ${SKIP_REASON_LABEL[reason] ?? (reason || 'delivery rule')}`,
      tone: 'muted',
    };
  }
  if (log.status === 'FAILED') {
    return { text: log.error_message || 'Failed', tone: 'bad' };
  }
  if (log.clicked_at) {
    return {
      text: log.clicked_action ? `Clicked "${log.clicked_action}"` : 'Clicked',
      tone: 'ok',
    };
  }
  if (log.dismissed_at) {
    return { text: 'Dismissed', tone: 'muted' };
  }
  if (log.status === 'PENDING') {
    return { text: 'Waiting for the worker', tone: 'muted' };
  }
  return { text: log.error_message || 'Success', tone: log.error_message ? 'bad' : 'muted' };
}

/** Compact delivery and engagement summary for a history row. */
export const RowStats: React.FC<{ stats?: NotificationStats }> = ({ stats }) => {
  if (!stats) {
    return <span className="text-xs text-ink-muted">Open for details</span>;
  }
  if (stats.total === 0) {
    return <span className="text-xs text-ink-muted">No devices yet</span>;
  }
  const rate = clickThroughRate(stats);
  return (
    <div className="whitespace-nowrap">
      <p className="tabular text-sm text-ink">
        {stats.delivered.toLocaleString()}
        <span className="text-ink-muted">/{stats.total.toLocaleString()}</span> delivered
      </p>
      <p className="tabular text-xs text-ink-muted">
        {stats.clicked.toLocaleString()} clicked
        {rate !== null && `, ${formatRate(rate)} CTR`}
        {stats.failed > 0 && <span className="text-bad">, {stats.failed} failed</span>}
        {stats.skipped > 0 && `, ${stats.skipped} skipped`}
      </p>
    </div>
  );
};

/** Clicked / CTR / dismissed tiles shown under the delivery breakdown. */
export const EngagementStats: React.FC<{ stats: NotificationStats }> = ({ stats }) => {
  const rate = clickThroughRate(stats);
  const items = [
    { key: 'clicked', label: 'Clicked', value: stats.clicked.toLocaleString() },
    { key: 'ctr', label: 'Click-through rate', value: formatRate(rate) },
    { key: 'dismissed', label: 'Dismissed', value: stats.dismissed.toLocaleString() },
  ];
  return (
    <dl className="grid grid-cols-3 divide-x divide-line rounded-panel border border-line">
      {items.map((i) => (
        <div key={i.key} data-stat className="px-4 py-3">
          <dt className="text-xs text-ink-muted">{i.label}</dt>
          <dd
            className={cn(
              'tabular text-xl font-extrabold',
              i.key === 'ctr' && rate === null ? 'text-ink-muted' : 'text-ink'
            )}
          >
            <span data-stat-value={i.key.toUpperCase()} className="inline-block">
              {i.value}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
};

/** Parses a stored JSON column, or null. */
export function readJson<T>(raw?: string | null): T | null {
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** "Topics news, sports; plan = pro or team" for the detail view, or null. */
export function filtersLabel(topicsRaw?: string | null, propsRaw?: string | null): string | null {
  const topics = readJson<string[]>(topicsRaw);
  const props = readJson<Record<string, unknown>>(propsRaw);
  const parts: string[] = [];
  if (Array.isArray(topics) && topics.length) {
    parts.push(`Topics ${topics.join(', ')}`);
  }
  if (props && typeof props === 'object') {
    Object.entries(props).forEach(([k, v]) => {
      parts.push(`${k} = ${Array.isArray(v) ? v.map(String).join(' or ') : String(v)}`);
    });
  }
  return parts.length ? parts.join('; ') : null;
}

const TTL_LABEL: Record<number, string> = {
  0: '0 s',
  3600: '1 hour',
  86400: '1 day',
  604800: '1 week',
};

/** "TTL 1 day, high urgency, collapse key score" or null when no option was set. */
export function optionsLabel(raw?: string | null): string | null {
  const o = readJson<PushDeliveryOptions>(raw);
  if (!o || typeof o !== 'object') {
    return null;
  }
  const parts: string[] = [];
  if (typeof o.ttl === 'number') {
    parts.push(`TTL ${TTL_LABEL[o.ttl] ?? `${o.ttl.toLocaleString()} s`}`);
  }
  if (o.urgency) {
    parts.push(`${o.urgency} urgency`);
  }
  if (o.collapseKey) {
    parts.push(`collapse key ${o.collapseKey}`);
  }
  return parts.length ? parts.join(', ') : null;
}
