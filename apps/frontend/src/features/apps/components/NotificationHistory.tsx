import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  RiCodeSSlashLine,
  RiDeleteBinLine,
  RiNotificationOffLine,
  RiRefreshLine,
  RiSearchLine,
  RiTimeLine,
  RiCloseCircleLine,
} from '@remixicon/react';
import ApiRequest from '@/utils/ApiRequest';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { clearAppNotifications } from '@/store/slices/appsSlice';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  Input,
  PanelHeader,
  Segmented,
  SkeletonRows,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { renderSolarOrCustom } from '@/utils/solarIcons';
import { cn } from '@/utils/cn';
import { PayloadPreviewModal } from './PayloadPreviewModal';
import { HistoryDetail, audienceLabel, type HistoryNotification } from './HistoryDetail';
import {
  formatPushDateTime,
  isCancelled,
  pushErrorMessage,
  readStoredPayload,
  readTargets,
  relativeTime,
} from './PushUtils';

interface NotificationHistoryProps {
  appId: string;
  isScheduled?: boolean;
}

type TypeFilter = 'all' | 'visible' | 'silent';

const PAGE_SIZE = 20;

/** Sent notifications (History tab) or upcoming scheduled ones (Scheduled tab). */
export const NotificationHistory: React.FC<NotificationHistoryProps> = ({
  appId,
  isScheduled = false,
}) => {
  const dispatch = useAppDispatch();
  const { selectedApp } = useAppSelector((state) => state.apps);
  const isViewer = selectedApp?.currentUserRole === 'viewer';
  const appName = selectedApp?.name || 'App';

  const [notifications, setNotifications] = useState<HistoryNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [page, setPage] = useState(0);

  const [detail, setDetail] = useState<HistoryNotification | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [preview, setPreview] = useState<HistoryNotification | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [toDelete, setToDelete] = useState<HistoryNotification | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchNotifications = useCallback(async () => {
    try {
      setLoading(true);
      const url = isScheduled
        ? `/apps/${appId}/notifications?scheduled=true`
        : `/apps/${appId}/notifications`;
      const res = await ApiRequest(url, 'get');
      setNotifications(Array.isArray(res?.data) ? res.data : []);
    } catch (error) {
      if (isCancelled(error)) {
        return;
      }
      toast.error(
        isScheduled ? 'Failed to load scheduled messages' : 'Failed to load notifications history'
      );
    } finally {
      setLoading(false);
    }
  }, [appId, isScheduled]);

  useEffect(() => {
    setPage(0);
    fetchNotifications();
  }, [fetchNotifications]);

  // Decrypt once per list for titles; rows that cannot be read show a neutral label.
  const summaries = useMemo(() => {
    const map = new Map<number, ReturnType<typeof readStoredPayload>>();
    notifications.forEach((n) => map.set(n.id, readStoredPayload(n.payload_json)));
    return map;
  }, [notifications]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notifications.filter((n) => {
      if (typeFilter === 'visible' && n.is_silent) {
        return false;
      }
      if (typeFilter === 'silent' && !n.is_silent) {
        return false;
      }
      if (!q) {
        return true;
      }
      const p = summaries.get(n.id);
      const haystack = [
        String(n.id),
        p?.title ?? '',
        p?.body ?? '',
        (readTargets(n.target_user_ids) ?? []).join(' '),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [notifications, summaries, query, typeFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const rows = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  const filtering = query.trim() !== '' || typeFilter !== 'all';

  const openDetail = (n: HistoryNotification) => {
    setDetail(n);
    setDetailOpen(true);
  };

  const openPreview = (n: HistoryNotification) => {
    // One dialog at a time: Esc and focus behave, and the two never race for the same request.
    setDetailOpen(false);
    setPreview(n);
    setPreviewOpen(true);
  };

  const askDelete = (n: HistoryNotification) => {
    setDetailOpen(false);
    setToDelete(n);
    setDeleteOpen(true);
  };

  const handleClearHistory = async () => {
    setClearing(true);
    try {
      const result = await dispatch(clearAppNotifications(appId));
      if (clearAppNotifications.fulfilled.match(result)) {
        toast.success('Notification history cleared');
        setConfirmClear(false);
        setDetailOpen(false);
        fetchNotifications();
      } else {
        toast.error(
          typeof result.payload === 'string' && result.payload
            ? result.payload
            : 'Failed to clear notification history.'
        );
      }
    } finally {
      setClearing(false);
    }
  };

  const handleDelete = async () => {
    if (!toDelete) {
      return;
    }
    setDeleting(true);
    try {
      await ApiRequest(`/apps/${appId}/notifications/${toDelete.id}`, 'delete');
      toast.success(isScheduled ? 'Scheduled notification cancelled' : 'Notification deleted');
      if (detail?.id === toDelete.id) {
        setDetailOpen(false);
      }
      setDeleteOpen(false);
      fetchNotifications();
    } catch (error) {
      toast.error(
        pushErrorMessage(
          error,
          isScheduled
            ? 'Failed to cancel the scheduled notification.'
            : 'Failed to delete the notification.'
        )
      );
    } finally {
      setDeleting(false);
    }
  };

  const title = isScheduled ? 'Scheduled notifications' : 'Notification history';
  const description = isScheduled
    ? 'Upcoming pushes, soonest first. Each one is stored encrypted until it sends.'
    : 'Your latest 100 notifications, newest first. Open one to see delivery per device.';

  return (
    <section className="rounded-panel border border-line bg-surface" aria-label={title}>
      <PanelHeader
        title={title}
        description={description}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={<RiRefreshLine size={16} className={cn(loading && 'animate-spin')} />}
              onClick={fetchNotifications}
              disabled={loading}
            >
              Refresh
            </Button>
            {!isScheduled && !isViewer && notifications.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                icon={<RiDeleteBinLine size={16} />}
                onClick={() => setConfirmClear(true)}
                disabled={clearing}
                className="text-bad hover:bg-bad-soft hover:text-bad"
              >
                Clear history
              </Button>
            )}
          </>
        }
      />

      {notifications.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
          <div className="relative min-w-[12rem] flex-1 sm:max-w-xs">
            <RiSearchLine
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <Input
              type="search"
              aria-label="Search notifications"
              placeholder="Search title, body or user id"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              className="h-9 pl-9"
            />
          </div>
          <Segmented
            label="Notification type"
            size="sm"
            value={typeFilter}
            onChange={(v) => {
              setTypeFilter(v);
              setPage(0);
            }}
            options={[
              { value: 'all', label: 'All' },
              { value: 'visible', label: 'Visible' },
              { value: 'silent', label: 'Data-only' },
            ]}
          />
          <span className="tabular ml-auto text-xs text-ink-muted">
            {filtering
              ? `${filtered.length} of ${notifications.length}`
              : `${notifications.length} total`}
          </span>
        </div>
      )}

      {loading && notifications.length === 0 ? (
        <SkeletonRows rows={4} />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={isScheduled ? <RiTimeLine size={20} /> : <RiNotificationOffLine size={20} />}
          title={isScheduled ? 'No scheduled notifications' : 'No notifications sent yet'}
          description={
            isScheduled
              ? 'Use the composer and pick Schedule to queue a push for later.'
              : 'Use the composer to send your first push notification.'
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<RiSearchLine size={20} />}
          title="Nothing matches these filters"
          description="Titles of notifications the dashboard cannot decrypt are not searchable. Try a user id or the notification number."
          action={
            <Button
              variant="secondary"
              size="sm"
              icon={<RiCloseCircleLine size={16} />}
              onClick={() => {
                setQuery('');
                setTypeFilter('all');
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          <Table aria-busy={loading || undefined}>
            <THead>
              <tr>
                <TH>Notification</TH>
                <TH className="hidden md:table-cell">Audience</TH>
                <TH className="hidden sm:table-cell">Type</TH>
                <TH>{isScheduled ? 'Scheduled for' : 'Sent'}</TH>
                <TH className="text-right">
                  <span className="sr-only">Actions</span>
                </TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((n) => {
                const p = summaries.get(n.id);
                const when = isScheduled && n.scheduled_at ? n.scheduled_at : n.created_at;
                return (
                  <TR
                    key={n.id}
                    interactive
                    tabIndex={0}
                    aria-label={`Open notification #${n.id}`}
                    onClick={() => openDetail(n)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openDetail(n);
                      }
                    }}
                    className="focus-visible:bg-raised/60 focus-visible:outline-none"
                  >
                    <TD className="max-w-[18rem]">
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-primary-soft text-primary">
                          {p?.icon && /^https?:\/\//i.test(p.icon) ? (
                            <img src={p.icon} alt="" className="h-full w-full object-cover" />
                          ) : (
                            renderSolarOrCustom(
                              p?.icon,
                              'solar:bell-bing-bold',
                              'h-4 w-4 text-sm leading-none'
                            )
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">
                            {p?.title || (
                              <span className="font-normal text-ink-muted">
                                Notification #{n.id}
                              </span>
                            )}
                          </p>
                          <p className="truncate text-xs text-ink-muted">
                            {p ? p.body || 'No body' : 'Encrypted payload. Open to decrypt.'}
                          </p>
                        </div>
                      </div>
                    </TD>
                    <TD className="hidden max-w-[14rem] truncate text-xs text-ink-soft md:table-cell">
                      {audienceLabel(n.target_user_ids)}
                    </TD>
                    <TD className="hidden sm:table-cell">
                      {n.is_silent ? <Badge>Data-only</Badge> : <Badge>Visible</Badge>}
                    </TD>
                    <TD className="whitespace-nowrap">
                      <p className="tabular text-sm text-ink">{formatPushDateTime(when)}</p>
                      <p
                        className={cn(
                          'text-xs',
                          isScheduled ? 'font-semibold text-signal-ink' : 'text-ink-muted'
                        )}
                      >
                        {relativeTime(when)}
                      </p>
                    </TD>
                    <TD className="text-right">
                      <div
                        className="flex items-center justify-end gap-1"
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        <IconButton label="View payload" size="sm" onClick={() => openPreview(n)}>
                          <RiCodeSSlashLine size={16} />
                        </IconButton>
                        {!isViewer && (
                          <IconButton
                            label={
                              isScheduled ? 'Cancel scheduled notification' : 'Delete notification'
                            }
                            size="sm"
                            tone="danger"
                            onClick={() => askDelete(n)}
                          >
                            <RiDeleteBinLine size={16} />
                          </IconButton>
                        )}
                      </div>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>

          {pageCount > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
              <span className="tabular text-xs text-ink-muted">
                {currentPage * PAGE_SIZE + 1}–
                {Math.min((currentPage + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={currentPage === 0}
                  onClick={() => setPage(currentPage - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={currentPage >= pageCount - 1}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <HistoryDetail
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        appId={appId}
        appName={appName}
        notification={detail}
        isScheduled={isScheduled}
        canDelete={!isViewer}
        onDelete={askDelete}
        onViewPayload={openPreview}
      />

      <PayloadPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        appId={appId}
        notificationId={preview?.id ?? null}
        rawPayloadJson={preview?.payload_json}
        appName={appName}
      />

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={handleClearHistory}
        loading={clearing}
        title="Clear notification history?"
        description="This deletes every notification for this app, including scheduled ones that have not sent yet, along with all delivery records and error logs. It cannot be undone."
        confirmLabel="Clear history"
      />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        loading={deleting}
        title={isScheduled ? 'Cancel scheduled notification?' : 'Delete notification?'}
        description={
          isScheduled
            ? `Notification #${toDelete?.id ?? ''} will be deleted and will not be sent to any devices.`
            : `Notification #${toDelete?.id ?? ''} and its delivery logs will be deleted. Devices that already received it keep it.`
        }
        confirmLabel={isScheduled ? 'Cancel notification' : 'Delete notification'}
      />
    </section>
  );
};
