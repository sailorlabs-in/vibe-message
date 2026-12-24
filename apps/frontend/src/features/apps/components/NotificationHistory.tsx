import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  getApiErrorCode,
  getApiErrorMessage,
  useCancelNotificationMutation,
  useClearAppNotificationsMutation,
  useDeleteNotificationMutation,
  useGetAppQuery,
  useGetNotificationHistoryQuery,
  useGetScheduledNotificationsQuery,
  type NotificationRecord,
} from '@/store/api';
import {
  Badge,
  Button,
  Callout,
  ConfirmDialog,
  EmptyState,
  IconButton,
  Input,
  LoadingBlock,
  NotificationIcon,
  PanelHeader,
  Segmented,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';
import { PayloadPreviewModal } from './PayloadPreviewModal';
import { HistoryDetail, audienceLabel, type HistoryNotification } from './HistoryDetail';
import { formatPushDateTime, readStoredPayload, readTargets, relativeTime } from './PushUtils';
import { RowStats } from './HistoryStats';

interface NotificationHistoryProps {
  appId: string;
  isScheduled?: boolean;
}

type TypeFilter = 'all' | 'visible' | 'silent';

const PAGE_SIZE = 20;
const EMPTY: NotificationRecord[] = [];
/** How long a row that arrived on a refetch keeps its "New" tag. */
const FRESH_FOR_MS = 4500;

/** Thin indeterminate bar under the header while a background refetch runs. */
const FetchingBar: React.FC<{ active: boolean }> = ({ active }) => {
  const track = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      if (!active || !track.current || motion.reduced()) {
        return;
      }
      const q = gsap.utils.selector(track);
      gsap.fromTo(
        q('[data-sweep]'),
        { xPercent: -100 },
        { xPercent: 340, duration: 1.1, ease: 'power1.inOut', repeat: -1 }
      );
      gsap.fromTo(track.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: DUR.micro });
    },
    { scope: track, dependencies: [active], revertOnUpdate: true }
  );
  return (
    <div
      ref={track}
      aria-hidden
      className={cn('relative h-0.5 overflow-hidden', active ? 'visible' : 'invisible')}
    >
      <span data-sweep className="absolute inset-y-0 left-0 w-1/4 rounded-full bg-primary/70" />
    </div>
  );
};

/** Sent notifications (History tab) or upcoming scheduled ones (Scheduled tab). */
export const NotificationHistory: React.FC<NotificationHistoryProps> = ({
  appId,
  isScheduled = false,
}) => {
  const { data: app } = useGetAppQuery(appId);
  const isViewer = app?.currentUserRole === 'viewer';
  const appName = app?.name || 'App';

  // One of the two lists, by tab. Both share the `Notifications:<appId>` tag.
  const historyQuery = useGetNotificationHistoryQuery(appId, { skip: isScheduled });
  const scheduledQuery = useGetScheduledNotificationsQuery(appId, { skip: !isScheduled });
  const list = isScheduled ? scheduledQuery : historyQuery;
  // `currentData`: never the previous app's list while this one loads.
  const notifications = list.currentData ?? EMPTY;
  const firstLoad = list.currentData === undefined && !list.isError;
  const refreshing = list.isFetching && !firstLoad;

  const [deleteNotification, { isLoading: deleting }] = useDeleteNotificationMutation();
  const [clearNotifications, { isLoading: clearing }] = useClearAppNotificationsMutation();
  const [cancelNotification, { isLoading: cancelling }] = useCancelNotificationMutation();
  const [toCancel, setToCancel] = useState<HistoryNotification | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [page, setPage] = useState(0);

  const [detail, setDetail] = useState<HistoryNotification | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [preview, setPreview] = useState<HistoryNotification | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [confirmClear, setConfirmClear] = useState(false);
  const [toDelete, setToDelete] = useState<HistoryNotification | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  /** True while the deleted row animates out, before the request starts. */
  const [exiting, setExiting] = useState(false);

  const root = useRef<HTMLElement>(null);
  const { contextSafe } = useGSAP({ scope: root });

  // Rows that arrive on a refetch (not the first load) get a "New" tag for a moment.
  const known = useRef<Set<number> | null>(null);
  const [fresh, setFresh] = useState<Set<number>>(() => new Set());
  const freshTimers = useRef<number[]>([]);
  useEffect(() => {
    setPage(0);
    known.current = null;
  }, [appId, isScheduled]);
  useEffect(() => () => freshTimers.current.forEach((t) => window.clearTimeout(t)), []);
  useEffect(() => {
    const current = list.currentData;
    if (!current) {
      return;
    }
    if (known.current === null) {
      known.current = new Set(current.map((n) => n.id));
      return;
    }
    const seen = known.current;
    const added = current.filter((n) => !seen.has(n.id)).map((n) => n.id);
    added.forEach((id) => seen.add(id));
    if (added.length === 0) {
      return;
    }
    setFresh((prev) => new Set([...prev, ...added]));
    freshTimers.current.push(
      window.setTimeout(() => {
        setFresh((prev) => {
          const next = new Set(prev);
          added.forEach((id) => next.delete(id));
          return next;
        });
      }, FRESH_FOR_MS)
    );
  }, [list.currentData]);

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

  const askCancel = (n: HistoryNotification) => {
    setDetailOpen(false);
    setToCancel(n);
    setCancelOpen(true);
  };

  const handleCancel = async () => {
    if (!toCancel || cancelling) {
      return;
    }
    try {
      // Optimistic: the row is labelled cancelled at once; the list then refetches.
      await cancelNotification({ appId, notificationId: toCancel.id }).unwrap();
      toast.success('Scheduled notification cancelled');
      setCancelOpen(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to cancel the scheduled notification.'));
      if (getApiErrorCode(error) === 'notification.not-cancellable') {
        // It went out (or was cancelled elsewhere) meanwhile: show the current state.
        setCancelOpen(false);
        void list.refetch();
      }
    }
  };

  /** Row positions captured before a removal, replayed as a FLIP slide after it. */
  const flipFrom = useRef<Map<string, number> | null>(null);

  const rowsOf = () =>
    Array.from(root.current?.querySelectorAll<HTMLElement>('tr[data-row]') ?? []);

  /** Animates the deleted row out sideways; resolves when it is gone (at once if reduced). */
  const animateRowOut = contextSafe((id: number) => {
    const row = root.current?.querySelector<HTMLElement>(`tr[data-row="${id}"]`);
    if (!row || motion.reduced()) {
      return Promise.resolve();
    }
    flipFrom.current = new Map(
      rowsOf().map((r) => [r.dataset.row as string, r.getBoundingClientRect().top])
    );
    return new Promise<void>((resolve) => {
      gsap.to(row, {
        autoAlpha: 0,
        x: -28,
        duration: 0.24,
        ease: EASE.in,
        onComplete: resolve,
      });
    });
  });

  /** Every visible row leaves with a quick stagger (clear history). Returns an undo. */
  const animateAllOut = contextSafe(() => {
    const rowsEls = rowsOf();
    if (!rowsEls.length || motion.reduced()) {
      return { done: Promise.resolve(), undo: () => undefined };
    }
    const done = new Promise<void>((resolve) => {
      gsap.to(rowsEls, {
        autoAlpha: 0,
        x: -20,
        duration: 0.2,
        stagger: Math.min(0.025, 0.3 / rowsEls.length),
        ease: EASE.in,
        onComplete: resolve,
      });
    });
    return {
      done,
      undo: () =>
        gsap.to(rowsEls, {
          autoAlpha: 1,
          x: 0,
          duration: DUR.enter,
          ease: EASE.out,
          clearProps: 'transform,opacity,visibility',
        }),
    };
  });

  const handleClearHistory = async () => {
    const motionOut = animateAllOut();
    try {
      await Promise.all([clearNotifications(appId).unwrap(), motionOut.done]);
      toast.success('Notification history cleared');
      setConfirmClear(false);
      setDetailOpen(false);
    } catch (error) {
      motionOut.undo();
      toast.error(getApiErrorMessage(error, 'Failed to clear notification history.'));
    }
  };

  const handleDelete = async () => {
    if (!toDelete) {
      return;
    }
    const id = toDelete.id;
    if (exiting || deleting) {
      return;
    }
    setExiting(true);
    await animateRowOut(id);
    setExiting(false);
    try {
      // Optimistic: the row leaves the cache now and comes back if the call fails.
      await deleteNotification({ appId, notificationId: id }).unwrap();
      toast.success('Notification deleted');
      if (detail?.id === id) {
        setDetailOpen(false);
      }
      setDeleteOpen(false);
    } catch (error) {
      flipFrom.current = null;
      toast.error(getApiErrorMessage(error, 'Failed to delete the notification.'));
    }
  };

  const rowKey = rows.map((n) => n.id).join(',');

  // After a delete: the rows below slide up into the gap (FLIP), new arrivals fade in.
  useGSAP(
    () => {
      const before = flipFrom.current;
      flipFrom.current = null;
      if (!before || motion.reduced()) {
        return;
      }
      rowsOf().forEach((row) => {
        const top = before.get(row.dataset.row as string);
        if (top === undefined) {
          gsap.fromTo(row, { autoAlpha: 0 }, { autoAlpha: 1, duration: DUR.enter, delay: 0.1 });
          return;
        }
        const dy = top - row.getBoundingClientRect().top;
        if (Math.abs(dy) > 0.5) {
          gsap.fromTo(
            row,
            { y: dy },
            { y: 0, duration: 0.38, ease: EASE.out, clearProps: 'transform' }
          );
        }
      });
    },
    { scope: root, dependencies: [rowKey] }
  );

  // Rows that arrived on a refetch drop in and their "New" tag pops.
  const animatedFresh = useRef<Set<number>>(new Set());
  useGSAP(
    () => {
      const ids = [...fresh].filter((id) => !animatedFresh.current.has(id));
      ids.forEach((id) => animatedFresh.current.add(id));
      if (!ids.length || !root.current || motion.reduced()) {
        return;
      }
      const q = gsap.utils.selector(root);
      ids.forEach((id, i) => {
        gsap.fromTo(
          q(`tr[data-row="${id}"]`),
          { autoAlpha: 0, y: -12 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.4,
            delay: i * 0.05,
            ease: EASE.out,
            clearProps: 'transform,opacity,visibility',
          }
        );
        gsap.fromTo(
          q(`[data-new-badge="${id}"]`),
          { scale: 0.3, autoAlpha: 0 },
          { scale: 1, autoAlpha: 1, duration: 0.5, delay: 0.15 + i * 0.05, ease: 'back.out(3)' }
        );
      });
    },
    { scope: root, dependencies: [fresh] }
  );

  // Filter and page changes: the visible rows rise in again (typing in search does not).
  const lastView = useRef(`${typeFilter}:${currentPage}`);
  useGSAP(
    () => {
      const view = `${typeFilter}:${currentPage}`;
      if (lastView.current === view) {
        return;
      }
      lastView.current = view;
      const rowsEls = rowsOf();
      if (!rowsEls.length || motion.reduced()) {
        return;
      }
      gsap.fromTo(
        rowsEls,
        { autoAlpha: 0, y: 8 },
        {
          autoAlpha: 1,
          y: 0,
          duration: DUR.enter,
          stagger: Math.min(0.025, 0.3 / rowsEls.length),
          ease: EASE.out,
          clearProps: 'transform,opacity,visibility',
        }
      );
    },
    { scope: root, dependencies: [typeFilter, currentPage] }
  );

  const title = isScheduled ? 'Scheduled notifications' : 'Notification history';
  const description = isScheduled
    ? 'Upcoming pushes, soonest first. Each one is stored encrypted until it sends.'
    : 'Your latest 100 notifications, newest first. Open one to see delivery per device.';

  return (
    <section ref={root} className="rounded-panel border border-line bg-surface" aria-label={title}>
      <PanelHeader
        title={title}
        description={description}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={<RiRefreshLine size={16} className={cn(list.isFetching && 'animate-spin')} />}
              onClick={() => list.refetch()}
              disabled={list.isFetching || list.isUninitialized}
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
      <FetchingBar active={refreshing} />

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

      {firstLoad ? (
        <LoadingBlock
          size="sm"
          label={isScheduled ? 'Loading scheduled notifications' : 'Loading notification history'}
        />
      ) : list.isError && !list.currentData ? (
        <div className="px-5 py-5">
          <Callout
            tone="bad"
            title={
              isScheduled
                ? 'Failed to load scheduled messages'
                : 'Failed to load notifications history'
            }
            action={
              <Button
                variant="secondary"
                size="sm"
                icon={<RiRefreshLine size={16} />}
                onClick={() => list.refetch()}
              >
                Retry
              </Button>
            }
          >
            {getApiErrorMessage(list.error, 'Check your connection and try again.')}
          </Callout>
        </div>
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
          <Table aria-busy={list.isFetching || undefined}>
            <THead>
              <tr>
                <TH>Notification</TH>
                <TH className="hidden md:table-cell">Audience</TH>
                {!isScheduled && <TH className="hidden sm:table-cell">Delivery</TH>}
                <TH className={isScheduled ? 'hidden sm:table-cell' : 'hidden lg:table-cell'}>
                  Type
                </TH>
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
                const cancelled = !!n.cancelled_at;
                return (
                  <TR
                    key={n.id}
                    data-row={n.id}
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
                          <NotificationIcon
                            icon={p?.icon}
                            fallbackClassName="h-4 w-4 text-sm leading-none"
                          />
                        </span>
                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-2">
                            <p className="truncate font-semibold text-ink">
                              {p?.title || (
                                <span className="font-normal text-ink-muted">
                                  Notification #{n.id}
                                </span>
                              )}
                            </p>
                            {cancelled && <Badge className="shrink-0">Cancelled</Badge>}
                            {fresh.has(n.id) && (
                              <span data-new-badge={n.id} className="inline-flex shrink-0">
                                <Badge tone="primary">New</Badge>
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-ink-muted">
                            {p ? p.body || 'No body' : 'Encrypted payload. Open to decrypt.'}
                          </p>
                        </div>
                      </div>
                    </TD>
                    <TD className="hidden max-w-[14rem] truncate text-xs text-ink-soft md:table-cell">
                      {audienceLabel(n.target_user_ids)}
                    </TD>
                    {!isScheduled && (
                      <TD className="hidden sm:table-cell">
                        {cancelled ? (
                          <span className="text-xs text-ink-muted">Not sent</span>
                        ) : (
                          <RowStats stats={n.stats} />
                        )}
                      </TD>
                    )}
                    <TD className={isScheduled ? 'hidden sm:table-cell' : 'hidden lg:table-cell'}>
                      {n.is_silent ? <Badge>Data-only</Badge> : <Badge>Visible</Badge>}
                    </TD>
                    <TD className="whitespace-nowrap">
                      <p className="tabular text-sm text-ink">{formatPushDateTime(when)}</p>
                      <p
                        className={cn(
                          'text-xs',
                          isScheduled && !cancelled
                            ? 'font-semibold text-signal-ink'
                            : 'text-ink-muted'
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
                        {!isViewer && isScheduled && !cancelled && (
                          <IconButton
                            label="Cancel scheduled notification"
                            size="sm"
                            onClick={() => askCancel(n)}
                          >
                            <RiCloseCircleLine size={16} />
                          </IconButton>
                        )}
                        {!isViewer && (
                          <IconButton
                            label="Delete notification"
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
        onCancel={askCancel}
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
        loading={deleting || exiting}
        title="Delete notification?"
        description={
          isScheduled
            ? `Notification #${toDelete?.id ?? ''} will be deleted and will not be sent to any devices.`
            : `Notification #${toDelete?.id ?? ''} and its delivery logs will be deleted. Devices that already received it keep it.`
        }
        confirmLabel="Delete notification"
      />

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={handleCancel}
        loading={cancelling}
        title="Cancel scheduled notification?"
        description={`Notification #${toCancel?.id ?? ''} will not be sent. It stays in this list, labelled cancelled, until you delete it.`}
        confirmLabel="Cancel notification"
      />
    </section>
  );
};
