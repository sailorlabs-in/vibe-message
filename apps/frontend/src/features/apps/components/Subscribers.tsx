import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiDeviceLine,
  RiRefreshLine,
  RiSearchLine,
} from '@remixicon/react';
import {
  getApiErrorMessage,
  useGetAppQuery,
  useGetAppSubscribersQuery,
  useUnregisterAppDevicesMutation,
  type Subscriber,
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
  Panel,
  PanelBody,
  PanelHeader,
  Select,
  StatusBadge,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { gsap, useGSAP, DUR, motion } from '@/lib/gsap';
import { formatDateTime, isAppAccessError } from './AppDetailsShared';
import { SubscriberTraits, isMuted } from './SubscriberTraits';

type SubscriberRow = Subscriber;

interface SubscribersProps {
  appId: string;
}

const PAGE_SIZE = 25;
const EMPTY: SubscriberRow[] = [];

export const Subscribers: React.FC<SubscribersProps> = ({ appId }) => {
  const { currentData: app, refetch: refetchApp } = useGetAppQuery(appId);
  const isViewer = app?.currentUserRole === 'viewer';
  const { currentData, error, isError, isFetching, refetch } = useGetAppSubscribersQuery(appId);
  const [unregisterDevices, { isLoading: removing }] = useUnregisterAppDevicesMutation();

  const subscribers: SubscriberRow[] = currentData ?? EMPTY;
  const loaded = currentData !== undefined;

  const root = useRef<HTMLDivElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const lastView = useRef<string | null>(null);
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const [page, setPage] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const allTopics = useMemo(
    () => Array.from(new Set(subscribers.flatMap((s) => s.topics ?? []))).sort(),
    [subscribers]
  );
  // A topic that no longer exists (devices removed) stops filtering.
  const topicFilter = allTopics.includes(topic) ? topic : '';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return subscribers.filter((s) => {
      if (topicFilter && !(s.topics ?? []).includes(topicFilter)) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        s.external_user_id.toLowerCase().includes(q) ||
        String(s.id) === q.replace(/^#/, '') ||
        (s.platform ?? '').toLowerCase().includes(q) ||
        (s.topics ?? []).some((t) => t.toLowerCase().includes(q)) ||
        Object.entries(s.properties ?? {}).some(([k, v]) =>
          `${k}=${String(v)}`.toLowerCase().includes(q)
        )
      );
    });
  }, [subscribers, query, topicFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const rows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const showTimezone = subscribers.some((s) => !!s.timezone);
  const showTraits = subscribers.some(
    (s) => (s.topics?.length ?? 0) > 0 || Object.keys(s.properties ?? {}).length > 0
  );
  const mutedCount = subscribers.filter((s) => isMuted(s.muted_until)).length;
  const activeCount = subscribers.filter((s) => s.is_active).length;
  const userCount = new Set(subscribers.map((s) => s.external_user_id)).size;
  const view = `${query.trim().toLowerCase()}|${topicFilter}|${safePage}`;

  // A new search or page crossfades the results instead of jumping.
  useGSAP(
    () => {
      const prev = lastView.current;
      lastView.current = view;
      if (prev === null || prev === view || !results.current || motion.reduced()) {
        return;
      }
      gsap.fromTo(
        results.current,
        { opacity: 0.25, y: 6 },
        {
          opacity: 1,
          y: 0,
          duration: DUR.enter,
          ease: 'power2.out',
          overwrite: 'auto',
          clearProps: 'transform,opacity',
        }
      );
    },
    { scope: root, dependencies: [view] }
  );

  const { contextSafe } = useGSAP({ scope: root });

  /** Folds the visible rows away, bottom first; resolves when they are gone. */
  const collapseRows = contextSafe((): Promise<void> => {
    const trs = Array.from(
      root.current?.querySelectorAll<HTMLTableRowElement>('tbody tr') ?? []
    ).slice(0, 30);
    if (!trs.length || motion.reduced()) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      gsap.to(trs, {
        opacity: 0,
        y: -8,
        scaleY: 0.85,
        transformOrigin: 'top center',
        // Let the confirm dialog leave first so the fold is visible.
        delay: DUR.exit,
        duration: DUR.exit + 0.04,
        ease: 'power2.in',
        stagger: { each: Math.min(0.025, 0.4 / trs.length), from: 'end' },
        onComplete: () => resolve(),
      });
    });
  });

  const restoreRows = contextSafe(() => {
    const trs = root.current?.querySelectorAll('tbody tr');
    if (trs?.length) {
      gsap.to(trs, {
        opacity: 1,
        y: 0,
        scaleY: 1,
        duration: DUR.enter,
        clearProps: 'transform,opacity',
      });
    }
  });

  const onRemoveAll = async () => {
    setConfirmOpen(false);
    try {
      await collapseRows();
      // Invalidates the subscribers and the app (device count); the list refetches empty.
      await unregisterDevices(appId).unwrap();
      toast.success('All devices removed');
      setQuery('');
      setPage(0);
    } catch (err) {
      restoreRows();
      toast.error(getApiErrorMessage(err, 'Could not remove the devices. Try again.'));
      if (isAppAccessError(err)) {
        // The role changed (e.g. now a viewer): reload it so the button disappears.
        void refetchApp();
      }
    }
  };

  const summary = !loaded
    ? 'Loading devices'
    : `${subscribers.length.toLocaleString()} ${subscribers.length === 1 ? 'device' : 'devices'} for ${userCount.toLocaleString()} ${userCount === 1 ? 'user' : 'users'}${mutedCount ? `, ${mutedCount.toLocaleString()} muted` : ''}. Devices appear here after your site calls registerDevice.`;

  return (
    <div ref={root} className="min-w-0">
      <Panel>
        <PanelHeader
          title="Subscribers"
          description={summary}
          actions={
            <>
              <Button
                variant="ghost"
                size="sm"
                icon={<RiRefreshLine size={16} />}
                onClick={() => void refetch()}
                loading={isFetching && loaded}
                disabled={isFetching}
              >
                Refresh
              </Button>
              {!isViewer && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmOpen(true)}
                  loading={removing}
                  disabled={removing || activeCount === 0}
                >
                  Remove all devices
                </Button>
              )}
            </>
          }
        />

        {isError && !isFetching && loaded && (
          <PanelBody className="border-b border-line">
            <Callout tone="signal" title="Showing the last list that loaded">
              {getApiErrorMessage(error, 'Could not refresh devices.')}
            </Callout>
          </PanelBody>
        )}

        {subscribers.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
            <label className="relative block min-w-[12rem] max-w-sm flex-1">
              <span className="sr-only">Search devices</span>
              <RiSearchLine
                size={16}
                aria-hidden
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
              />
              <Input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
                placeholder="Search by user id, browser, topic or property"
                className="pl-9"
              />
            </label>
            {allTopics.length > 0 && (
              <label className="block w-full sm:w-52">
                <span className="sr-only">Filter by topic</span>
                <Select
                  value={topicFilter}
                  onChange={(e) => {
                    setTopic(e.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">All topics</option>
                  {allTopics.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </label>
            )}
          </div>
        )}

        <div ref={results}>
          {!loaded ? (
            isError && !isFetching ? (
              <PanelBody>
                <Callout
                  tone="bad"
                  title="Devices could not be loaded"
                  action={
                    <Button variant="secondary" size="sm" onClick={() => void refetch()}>
                      Try again
                    </Button>
                  }
                >
                  {getApiErrorMessage(error, 'Could not load devices. Try again.')}
                </Callout>
              </PanelBody>
            ) : (
              <LoadingBlock size="sm" label="Loading devices" className="min-h-[16rem]" />
            )
          ) : subscribers.length === 0 ? (
            <EmptyState
              icon={<RiDeviceLine size={22} />}
              title="No devices yet"
              description="A device appears here once a browser on your site registers through the SDK. Copy the integration snippet from the overview to get started."
              action={
                <Link
                  to="?tab=overview"
                  className="text-sm font-semibold text-primary underline-offset-4 hover:underline"
                >
                  Open the integration snippet
                </Link>
              }
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<RiSearchLine size={22} />}
              title="No devices match your search"
              description="Check the user id or topic, or clear the filters to see every device."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setQuery('');
                    setTopic('');
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          ) : (
            <>
              <Table>
                <THead>
                  <TR>
                    <TH>External user id</TH>
                    <TH>Browser</TH>
                    <TH>Status</TH>
                    {showTraits && <TH className="hidden md:table-cell">Topics and properties</TH>}
                    {showTimezone && <TH className="hidden lg:table-cell">Timezone</TH>}
                    <TH className="hidden sm:table-cell">Registered</TH>
                    <TH className="hidden md:table-cell">Last updated</TH>
                  </TR>
                </THead>
                <TBody>
                  {rows.map((s) => (
                    <TR key={s.id}>
                      <TD className="max-w-[18rem]">
                        <p
                          className="truncate font-mono text-xs text-ink"
                          title={s.external_user_id}
                        >
                          {s.external_user_id}
                        </p>
                        <p className="tabular mt-0.5 text-2xs text-ink-muted">Device {s.id}</p>
                      </TD>
                      <TD>
                        <Badge>{s.platform || 'Web Push'}</Badge>
                      </TD>
                      <TD>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={s.is_active ? 'ACTIVE' : 'INACTIVE'} />
                          {isMuted(s.muted_until) && (
                            <span title={`Muted until ${formatDateTime(s.muted_until)}`}>
                              <Badge tone="signal">
                                Muted until {formatDateTime(s.muted_until)}
                              </Badge>
                            </span>
                          )}
                        </div>
                      </TD>
                      {showTraits && (
                        <TD className="hidden max-w-[20rem] md:table-cell">
                          <SubscriberTraits
                            topics={s.topics}
                            properties={s.properties}
                            activeTopic={topicFilter}
                          />
                        </TD>
                      )}
                      {showTimezone && (
                        <TD className="hidden whitespace-nowrap text-ink-soft lg:table-cell">
                          {s.timezone || 'Unknown'}
                        </TD>
                      )}
                      <TD className="tabular hidden whitespace-nowrap text-ink-soft sm:table-cell">
                        {formatDateTime(s.created_at)}
                      </TD>
                      <TD className="tabular hidden whitespace-nowrap text-ink-soft md:table-cell">
                        {formatDateTime(s.updated_at)}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>

              {pageCount > 1 && (
                <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm text-ink-muted">
                  <span className="tabular">
                    {safePage * PAGE_SIZE + 1}–
                    {Math.min(filtered.length, (safePage + 1) * PAGE_SIZE)} of{' '}
                    {filtered.length.toLocaleString()}
                  </span>
                  <div className="flex items-center gap-1">
                    <IconButton
                      label="Previous page"
                      size="sm"
                      disabled={safePage === 0}
                      onClick={() => setPage(safePage - 1)}
                    >
                      <RiArrowLeftSLine size={18} />
                    </IconButton>
                    <span className="tabular px-1">
                      Page {safePage + 1} of {pageCount}
                    </span>
                    <IconButton
                      label="Next page"
                      size="sm"
                      disabled={safePage >= pageCount - 1}
                      onClick={() => setPage(safePage + 1)}
                    >
                      <RiArrowRightSLine size={18} />
                    </IconButton>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </Panel>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={onRemoveAll}
        title="Remove all devices?"
        description={`All ${activeCount.toLocaleString()} devices stop receiving notifications until your site registers them again. Your users have to visit the site again for that to happen.`}
        confirmLabel="Remove all devices"
      />
    </div>
  );
};
