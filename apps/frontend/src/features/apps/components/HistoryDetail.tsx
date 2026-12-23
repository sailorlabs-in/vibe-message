import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { RiCodeSSlashLine, RiDeleteBinLine, RiRefreshLine } from '@remixicon/react';
import ApiRequest from '@/utils/ApiRequest';
import {
  Badge,
  Button,
  Callout,
  DescriptionList,
  EmptyState,
  IconButton,
  Modal,
  NotificationCard,
  Skeleton,
  SkeletonRows,
  StatusBadge,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { cn } from '@/utils/cn';
import { useHistoryPayload, payloadClickUrl } from './HistoryPayload';
import { formatPushDateTime, isCancelled, readTargets, relativeTime } from './PushUtils';

export interface HistoryNotification {
  id: number;
  payload_json: string;
  is_silent: boolean;
  created_at: string;
  scheduled_at?: string | null;
  target_user_ids?: string | null;
}

export type HistoryLogStatus = 'PENDING' | 'SENT' | 'FAILED' | 'DELIVERED';

export interface HistoryLog {
  id: number;
  status: HistoryLogStatus;
  error_message: string | null;
  sent_at: string;
  device_token_id: number;
  device_token?: {
    id: number;
    external_user_id: string;
    platform?: string;
  };
}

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
  onViewPayload: (n: HistoryNotification) => void;
}

const STAT_ORDER: Array<{ status: HistoryLogStatus; label: string; bar: string }> = [
  { status: 'DELIVERED', label: 'Delivered', bar: 'bg-ok' },
  { status: 'SENT', label: 'Sent', bar: 'bg-ok/45' },
  { status: 'FAILED', label: 'Failed', bar: 'bg-bad' },
  { status: 'PENDING', label: 'Pending', bar: 'bg-signal' },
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
  onViewPayload,
}) => {
  const id = notification?.id ?? null;
  const { data, loading: payloadLoading } = useHistoryPayload(
    appId,
    id,
    notification?.payload_json,
    open
  );
  const [logs, setLogs] = useState<HistoryLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const fetchLogs = useCallback(async () => {
    if (!id) {
      return;
    }
    try {
      setLogsLoading(true);
      const res = await ApiRequest(`/apps/${appId}/notifications/${id}/logs`, 'get');
      setLogs(Array.isArray(res?.data) ? res.data : []);
    } catch (error) {
      if (!isCancelled(error)) {
        toast.error('Failed to load logs');
      }
    } finally {
      setLogsLoading(false);
    }
  }, [appId, id]);

  useEffect(() => {
    if (open && !isScheduled) {
      setLogs([]);
      fetchLogs();
    }
  }, [open, isScheduled, fetchLogs]);

  const counts = useMemo(() => {
    const c: Record<HistoryLogStatus, number> = { DELIVERED: 0, SENT: 0, FAILED: 0, PENDING: 0 };
    logs.forEach((l) => {
      if (l.status in c) {
        c[l.status] += 1;
      }
    });
    return c;
  }, [logs]);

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
                {isScheduled ? 'Cancel notification' : 'Delete notification'}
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
        <div className="space-y-6">
          <div className="grid gap-5 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
            <div className="flex items-start rounded-panel bg-canvas p-4">
              {payloadLoading ? (
                <Skeleton className="h-[4.5rem] w-full rounded-[12px]" />
              ) : notification.is_silent || payload?.silent ? (
                <p className="text-sm text-ink-soft">
                  <span className="font-bold text-ink">Data-only push.</span> Nothing was shown on
                  screen.
                </p>
              ) : (
                <NotificationCard
                  title={payload?.title || 'Untitled notification'}
                  body={payload?.body}
                  icon={payload?.icon}
                  image={payload?.image}
                  appName={appName}
                  time={isScheduled ? 'later' : 'sent'}
                />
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
                {
                  label: 'Type',
                  value: notification.is_silent ? 'Data-only (silent)' : 'Visible',
                },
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

          {isScheduled ? (
            <Callout tone="signal" title="Waiting to send">
              Goes out{' '}
              {notification.scheduled_at
                ? `on ${formatPushDateTime(notification.scheduled_at)}`
                : 'at its scheduled time'}
              . Delivery logs appear in History after it is sent. Cancel it to delete it before
              then.
            </Callout>
          ) : (
            <section aria-labelledby="history-delivery" className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 id="history-delivery" className="text-sm font-bold text-ink">
                  Delivery
                </h3>
                <IconButton
                  label="Refresh logs"
                  size="sm"
                  onClick={fetchLogs}
                  disabled={logsLoading}
                >
                  <RiRefreshLine size={16} className={cn(logsLoading && 'animate-spin')} />
                </IconButton>
              </div>

              {logs.length > 0 && (
                <div className="rounded-panel border border-line">
                  <div className="flex h-1.5 overflow-hidden rounded-t-panel bg-raised" aria-hidden>
                    {STAT_ORDER.map((s) =>
                      counts[s.status] > 0 ? (
                        <span
                          key={s.status}
                          className={s.bar}
                          style={{ width: `${(counts[s.status] / logs.length) * 100}%` }}
                        />
                      ) : null
                    )}
                  </div>
                  <dl className="grid grid-cols-2 divide-line sm:grid-cols-5 sm:divide-x">
                    <div className="px-4 py-3">
                      <dt className="text-xs text-ink-muted">Devices</dt>
                      <dd className="tabular text-xl font-extrabold text-ink">{logs.length}</dd>
                    </div>
                    {STAT_ORDER.map((s) => (
                      <div key={s.status} className="px-4 py-3">
                        <dt className="text-xs text-ink-muted">{s.label}</dt>
                        <dd
                          className={cn(
                            'tabular text-xl font-extrabold',
                            s.status === 'FAILED' && counts.FAILED > 0 ? 'text-bad' : 'text-ink'
                          )}
                        >
                          {counts[s.status]}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              <div className="overflow-hidden rounded-panel border border-line">
                {logsLoading && logs.length === 0 ? (
                  <SkeletonRows rows={3} />
                ) : logs.length === 0 ? (
                  <EmptyState
                    title="No delivery logs found"
                    description="Logs appear once the worker hands the push to each device. If this stays empty, no active device matched the audience."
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
                        {logs.map((log) => (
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
                              <StatusBadge status={log.status} />
                            </TD>
                            <TD
                              className={cn(
                                'max-w-[16rem] text-xs',
                                log.error_message ? 'break-words text-bad' : 'text-ink-muted'
                              )}
                            >
                              {log.error_message ||
                                (log.status === 'PENDING' ? 'Waiting for the worker' : 'Success')}
                            </TD>
                          </TR>
                        ))}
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
