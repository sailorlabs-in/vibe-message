import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RiCloseCircleLine,
  RiCodeSSlashLine,
  RiDeleteBinLine,
  RiRefreshLine,
} from '@remixicon/react';
import {
  getApiErrorMessage,
  useGetNotificationLogsQuery,
  type NotificationLogEntry,
  type NotificationLogStatus,
  type NotificationStats,
} from '@/store/api';
import {
  Badge,
  Button,
  Callout,
  DescriptionList,
  DispatchLoader,
  EmptyState,
  IconButton,
  Modal,
  NotificationCard,
  Skeleton,
  StatusBadge,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';
import { useHistoryPayload, payloadClickUrl } from './HistoryPayload';
import { formatPushDateTime, readTargets, relativeTime } from './PushUtils';
import {
  EngagementStats,
  filtersLabel,
  logInformation,
  optionsLabel,
  statsFromLogs,
} from './HistoryStats';

export interface HistoryNotification {
  id: number;
  payload_json: string;
  is_silent: boolean;
  created_at: string;
  scheduled_at?: string | null;
  target_user_ids?: string | null;
  cancelled_at?: string | null;
  target_topics?: string | null;
  target_properties?: string | null;
  options_json?: string | null;
  stats?: NotificationStats;
}

export type HistoryLogStatus = NotificationLogStatus;
export type HistoryLog = NotificationLogEntry;

/** Live delivery logs refresh this often while the dialog is open and devices are in flight. */
const LOG_POLL_MS = 5000;
/** A push this young with no logs yet is probably still queued: keep polling for its logs. */
const FRESH_MS = 2 * 60 * 1000;
const EMPTY_LOGS: HistoryLog[] = [];

export interface HistoryDetailProps {
  open: boolean;
  onClose: () => void;
  appId: string;
  appName: string;
  notification: HistoryNotification | null;
  isScheduled: boolean;
  /** Viewers cannot delete or cancel. */
  canDelete: boolean;
  onDelete: (n: HistoryNotification) => void;
  /** Cancels a scheduled push that has not gone out (moderator+). */
  onCancel?: (n: HistoryNotification) => void;
  onViewPayload: (n: HistoryNotification) => void;
}

const STAT_ORDER: Array<{ status: HistoryLogStatus; label: string; bar: string }> = [
  { status: 'DELIVERED', label: 'Delivered', bar: 'bg-ok' },
  { status: 'SENT', label: 'Sent', bar: 'bg-ok/45' },
  { status: 'FAILED', label: 'Failed', bar: 'bg-bad' },
  { status: 'PENDING', label: 'Pending', bar: 'bg-signal' },
  { status: 'SKIPPED', label: 'Skipped', bar: 'bg-line-strong' },
];

export function audienceLabel(raw?: string | null): string {
  const ids = readTargets(raw);
  if (!ids) {
    return 'All devices';
  }
  if (ids.length === 1) {
    return ids[0];
  }
  return `${ids.length} users (${ids.join(', ')})`;
}

/** One notification: device preview, delivery breakdown and per-device logs. */
export const HistoryDetail: React.FC<HistoryDetailProps> = ({
  open,
  onClose,
  appId,
  appName,
  notification,
  isScheduled,
  canDelete,
  onDelete,
  onCancel,
  onViewPayload,
}) => {
  const cancelled = !!notification?.cancelled_at;
  const id = notification?.id ?? null;
  const { data, loading: payloadLoading } = useHistoryPayload(
    appId,
    id,
    notification?.payload_json,
    open
  );
  // Poll while anything is still in flight; decided from the latest result.
  const [poll, setPoll] = useState(true);
  const logsQuery = useGetNotificationLogsQuery(
    { appId, notificationId: id ?? 0 },
    {
      skip: !open || isScheduled || cancelled || !id,
      pollingInterval: open && poll ? LOG_POLL_MS : 0,
      skipPollingIfUnfocused: true,
    }
  );
  // `currentData`: never another notification's logs while this one loads.
  const logs = logsQuery.currentData ?? EMPTY_LOGS;
  const logsLoading = logsQuery.currentData === undefined && logsQuery.isFetching;
  const logsRefreshing = logsQuery.isFetching && !logsLoading;

  useEffect(() => {
    if (!open || isScheduled) {
      return;
    }
    const inFlight = logs.some((l) => l.status === 'PENDING' || l.status === 'SENT');
    const created = notification ? new Date(notification.created_at).getTime() : 0;
    const fresh = logs.length === 0 && Date.now() - created < FRESH_MS;
    setPoll(inFlight || fresh);
  }, [open, isScheduled, logs, notification]);

  useEffect(() => {
    if (open) {
      setPoll(true);
    }
  }, [open, id]);

  const counts = useMemo(() => {
    const c: Record<HistoryLogStatus, number> = {
      DELIVERED: 0,
      SENT: 0,
      FAILED: 0,
      PENDING: 0,
      SKIPPED: 0,
    };
    logs.forEach((l) => {
      if (l.status in c) {
        c[l.status] += 1;
      }
    });
    return c;
  }, [logs]);
  // Live from the logs once they load; the list's aggregate until then.
  const engagement = useMemo(
    () => (logs.length ? statsFromLogs(logs) : (notification?.stats ?? null)),
    [logs, notification?.stats]
  );
  const filters = filtersLabel(notification?.target_topics, notification?.target_properties);
  const options = optionsLabel(notification?.options_json);

  const content = useRef<HTMLDivElement>(null);
  const hasLogs = logs.length > 0;

  // The preview card drops in once the payload is decrypted.
  useGSAP(
    () => {
      if (!open || payloadLoading || !content.current || motion.reduced()) {
        return;
      }
      gsap.fromTo(
        gsap.utils.selector(content)('[data-detail-card]'),
        { autoAlpha: 0, y: -10, scale: 0.97 },
        { autoAlpha: 1, y: 0, scale: 1, duration: 0.42, ease: EASE.spring }
      );
    },
    { scope: content, dependencies: [open, payloadLoading, id] }
  );

  // First logs for this notification: the delivery bar fills segment by segment and the
  // stats rise in.
  useGSAP(
    () => {
      if (!hasLogs || !content.current || motion.reduced()) {
        return;
      }
      const q = gsap.utils.selector(content);
      gsap
        .timeline()
        .fromTo(
          q('[data-bar-seg]'),
          { scaleX: 0 },
          {
            scaleX: 1,
            transformOrigin: 'left center',
            duration: 0.5,
            stagger: 0.14,
            ease: 'power3.out',
          }
        )
        .fromTo(
          q('[data-stat]'),
          { autoAlpha: 0, y: 8 },
          { autoAlpha: 1, y: 0, duration: DUR.enter, stagger: 0.05, ease: EASE.out },
          0.05
        );
    },
    { scope: content, dependencies: [hasLogs, id] }
  );

  // Polling updates: a device whose status moved (Pending → Sent → Delivered) pops its
  // badge, changed totals bounce, and a status seen for the first time grows its segment.
  const seen = useRef<{ id: number | null; status: Map<number, string>; counts: typeof counts }>({
    id: null,
    status: new Map(),
    counts,
  });
  useGSAP(
    () => {
      const before = seen.current;
      // The first logs of a notification are handled by the fill-in timeline above.
      const sameNotification = before.id === id && before.status.size > 0;
      seen.current = { id, status: new Map(logs.map((l) => [l.id, l.status])), counts };
      if (!sameNotification || !content.current || motion.reduced()) {
        return;
      }
      const q = gsap.utils.selector(content);
      logs.forEach((l) => {
        const was = before.status.get(l.id);
        if (was && was !== l.status) {
          gsap.fromTo(
            q(`[data-log-status="${l.id}"]`),
            { scale: 0.55, autoAlpha: 0.2 },
            { scale: 1, autoAlpha: 1, duration: 0.5, ease: 'back.out(3)' }
          );
        }
      });
      STAT_ORDER.forEach(({ status }) => {
        if (before.counts[status] === counts[status]) {
          return;
        }
        gsap.fromTo(
          q(`[data-stat-value="${status}"]`),
          { scale: 1.35, y: -3 },
          { scale: 1, y: 0, duration: 0.45, ease: 'back.out(3)' }
        );
        if (before.counts[status] === 0 && counts[status] > 0) {
          gsap.fromTo(
            q(`[data-bar-seg="${status}"]`),
            { scaleX: 0 },
            { scaleX: 1, transformOrigin: 'left center', duration: 0.45, ease: 'power3.out' }
          );
        }
      });
    },
    { scope: content, dependencies: [logs, id] }
  );

  const payload = data?.payload;
  const clickUrl = payloadClickUrl(payload);
  const when = isScheduled ? notification?.scheduled_at : notification?.created_at;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={notification ? `Notification #${notification.id}` : 'Notification'}
      description={
        when
          ? `${isScheduled ? 'Scheduled for' : 'Sent'} ${formatPushDateTime(when)} (${relativeTime(when)})`
          : undefined
      }
      footer={
        notification && (
          <>
            {canDelete && (
              <Button
                variant="ghost"
                icon={<RiDeleteBinLine size={16} />}
                onClick={() => onDelete(notification)}
                className="mr-auto text-bad hover:bg-bad-soft hover:text-bad"
              >
                Delete notification
              </Button>
            )}
            {canDelete && onCancel && isScheduled && !cancelled && (
              <Button
                variant="secondary"
                icon={<RiCloseCircleLine size={16} />}
                onClick={() => onCancel(notification)}
              >
                Cancel notification
              </Button>
            )}
            <Button
              variant="secondary"
              icon={<RiCodeSSlashLine size={16} />}
              onClick={() => onViewPayload(notification)}
            >
              View payload
            </Button>
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </>
        )
      }
    >
      {notification && (
        <div ref={content} className="space-y-6">
          <div className="grid gap-5 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
            <div className="flex items-start rounded-panel bg-canvas p-4">
              {payloadLoading ? (
                <Skeleton className="h-[4.5rem] w-full rounded-[12px]" />
              ) : notification.is_silent || payload?.silent ? (
                <p data-detail-card className="text-sm text-ink-soft">
                  <span className="font-bold text-ink">Data-only push.</span> Nothing was shown on
                  screen.
                </p>
              ) : (
                <div data-detail-card className="w-full">
                  <NotificationCard
                    title={payload?.title || 'Untitled notification'}
                    body={payload?.body}
                    icon={payload?.icon}
                    image={payload?.image}
                    appName={appName}
                    time={isScheduled ? 'later' : 'sent'}
                  />
                </div>
              )}
            </div>
            <DescriptionList
              items={[
                {
                  label: 'Audience',
                  value: (
                    <span className="break-all">{audienceLabel(notification.target_user_ids)}</span>
                  ),
                },
                ...(filters
                  ? [{ label: 'Filters', value: <span className="break-all">{filters}</span> }]
                  : []),
                {
                  label: 'Type',
                  value: notification.is_silent ? 'Data-only (silent)' : 'Visible',
                },
                ...(options ? [{ label: 'Delivery options', value: options }] : []),
                ...(cancelled
                  ? [
                      {
                        label: 'Cancelled',
                        value: formatPushDateTime(notification.cancelled_at),
                      },
                    ]
                  : []),
                {
                  label: 'Click action',
                  value: clickUrl ? (
                    <span className="break-all font-mono text-xs">{clickUrl}</span>
                  ) : (
                    <span className="text-ink-muted">None</span>
                  ),
                },
                {
                  label: 'Created',
                  value: formatPushDateTime(notification.created_at),
                },
                {
                  label: 'Payload',
                  value: (
                    <Badge tone={data?.is_encrypted === false ? 'signal' : 'ok'} dot>
                      {data?.is_encrypted === false ? 'Legacy plain text' : 'Encrypted at rest'}
                    </Badge>
                  ),
                },
              ]}
            />
          </div>

          {cancelled ? (
            <Callout title="Cancelled">
              This scheduled notification was cancelled on{' '}
              {formatPushDateTime(notification.cancelled_at)} and will not be sent to any device.
            </Callout>
          ) : isScheduled ? (
            <Callout tone="signal" title="Waiting to send">
              Goes out{' '}
              {notification.scheduled_at
                ? `on ${formatPushDateTime(notification.scheduled_at)}`
                : 'at its scheduled time'}
              . Delivery logs appear in History after it is sent. Cancel it to stop it, or delete
              it.
            </Callout>
          ) : (
            <section aria-labelledby="history-delivery" className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <h3 id="history-delivery" className="text-sm font-bold text-ink">
                    Delivery
                  </h3>
                  {poll && hasLogs && (
                    <Badge tone="signal" dot live>
                      Live
                    </Badge>
                  )}
                </div>
                <IconButton
                  label="Refresh logs"
                  size="sm"
                  onClick={() => logsQuery.refetch()}
                  disabled={logsQuery.isFetching}
                >
                  <RiRefreshLine size={16} className={cn(logsRefreshing && 'animate-spin')} />
                </IconButton>
              </div>

              {logs.length > 0 && (
                <div className="rounded-panel border border-line">
                  <div className="flex h-1.5 overflow-hidden rounded-t-panel bg-raised" aria-hidden>
                    {STAT_ORDER.map((s) =>
                      counts[s.status] > 0 ? (
                        <span
                          key={s.status}
                          data-bar-seg={s.status}
                          className={s.bar}
                          style={{ width: `${(counts[s.status] / logs.length) * 100}%` }}
                        />
                      ) : null
                    )}
                  </div>
                  <dl className="grid grid-cols-2 divide-line sm:grid-cols-6 sm:divide-x">
                    <div data-stat className="px-4 py-3">
                      <dt className="text-xs text-ink-muted">Devices</dt>
                      <dd className="tabular text-xl font-extrabold text-ink">{logs.length}</dd>
                    </div>
                    {STAT_ORDER.map((s) => (
                      <div key={s.status} data-stat className="px-4 py-3">
                        <dt className="text-xs text-ink-muted">{s.label}</dt>
                        <dd
                          className={cn(
                            'tabular text-xl font-extrabold',
                            s.status === 'FAILED' && counts.FAILED > 0 ? 'text-bad' : 'text-ink'
                          )}
                        >
                          <span data-stat-value={s.status} className="inline-block">
                            {counts[s.status]}
                          </span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {engagement && engagement.total > 0 && !notification.is_silent && (
                <EngagementStats stats={engagement} />
              )}

              <div className="overflow-hidden rounded-panel border border-line">
                {logsLoading ? (
                  <div className="flex min-h-[12rem] items-center justify-center" aria-busy="true">
                    <DispatchLoader size="sm" label="Loading delivery logs" />
                  </div>
                ) : logsQuery.isError && !hasLogs ? (
                  <div className="p-4">
                    <Callout
                      tone="bad"
                      title="Delivery logs could not be loaded"
                      action={
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<RiRefreshLine size={16} />}
                          onClick={() => logsQuery.refetch()}
                        >
                          Retry
                        </Button>
                      }
                    >
                      {getApiErrorMessage(logsQuery.error, 'Failed to load logs')}
                    </Callout>
                  </div>
                ) : logs.length === 0 ? (
                  <EmptyState
                    title={poll ? 'Waiting for the worker' : 'No delivery logs found'}
                    description={
                      poll
                        ? 'Logs appear once the worker hands the push to each device. This view checks again every few seconds.'
                        : 'Logs appear once the worker hands the push to each device. If this stays empty, no active device matched the audience.'
                    }
                  />
                ) : (
                  <div className="scrollbar-thin max-h-80 overflow-y-auto">
                    <Table>
                      <THead className="sticky top-0 z-[1] bg-surface">
                        <tr>
                          <TH>Recipient user id</TH>
                          <TH className="hidden sm:table-cell">Device</TH>
                          <TH className="hidden md:table-cell">Platform</TH>
                          <TH>Status</TH>
                          <TH>Information</TH>
                        </tr>
                      </THead>
                      <TBody>
                        {logs.map((log) => {
                          const info = logInformation(log);
                          return (
                            <TR key={log.id}>
                              <TD className="max-w-[12rem] truncate font-mono text-xs">
                                {log.device_token?.external_user_id || 'Unknown'}
                              </TD>
                              <TD className="tabular hidden text-xs text-ink-soft sm:table-cell">
                                Device #{log.device_token?.id || log.device_token_id}
                              </TD>
                              <TD className="hidden md:table-cell">
                                <Badge>{log.device_token?.platform || 'Web Push'}</Badge>
                              </TD>
                              <TD>
                                <span data-log-status={log.id} className="inline-flex">
                                  <StatusBadge status={log.status} />
                                </span>
                              </TD>
                              <TD
                                className={cn(
                                  'max-w-[16rem] break-words text-xs',
                                  info.tone === 'bad'
                                    ? 'text-bad'
                                    : info.tone === 'ok'
                                      ? 'font-semibold text-ok'
                                      : 'text-ink-muted'
                                )}
                              >
                                {info.text}
                              </TD>
                            </TR>
                          );
                        })}
                      </TBody>
                    </Table>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </Modal>
  );
};
