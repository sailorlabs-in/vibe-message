import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  RiAddLine,
  RiDeleteBinLine,
  RiEditLine,
  RiHistoryLine,
  RiMore2Line,
  RiPauseLine,
  RiPlayLine,
  RiSearchLine,
  RiTimerLine,
} from '@remixicon/react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Callout,
  ConfirmDialog,
  CountUp,
  EmptyState,
  IconButton,
  Input,
  LoadingBlock,
  Menu,
  PageHeader,
  Panel,
  Segmented,
  Select,
  Spinner,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
  useStaggerIn,
} from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';
import { useAppSelector } from '@/store/store';
import {
  getApiErrorMessage,
  isCancelledError,
  useDeleteCronJobMutation,
  useGetCronJobsQuery,
  useRunCronJobNowMutation,
  useToggleCronJobMutation,
  type CronJob,
  type HttpMethod,
} from '@/store/api';
import { useSystem } from '@/context/SystemContext';
import { describeCron } from '@/features/cron-jobs/utils/cronHelper';
import { CronJobEditorModal } from './CronJobEditorModal';
import { CronJobLogsModal } from './CronJobLogsModal';
import { JobStateBadge, RunResultBadge, formatRelative } from './CronJobBits';

type StatusFilter = 'all' | 'active' | 'paused' | 'failing';
const METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'];

/** After "Run now", the list is refetched this often until the run shows up. */
const RUN_POLL_MS = 2500;
const RUN_MAX_POLLS = 4;

/** A manual run waiting for its result: `since` is the job's last run before it. */
interface PendingRun {
  since: string | null;
  polls: number;
}

/** What the row animations compare between two renders of a job. */
interface RowSnapshot {
  lastRun: string | null;
  enabled: boolean;
  status: CronJob['last_status'];
}

export const CronJobs: React.FC = () => {
  const { user } = useAppSelector((state) => state.auth);
  const { isSelfHosted } = useSystem();

  const { data, isError, error, isFetching, refetch } = useGetCronJobsQuery();
  const [toggleCronJob, toggleState] = useToggleCronJobMutation();
  const [runCronJobNow, runState] = useRunCronJobNowMutation();
  const [deleteCronJob] = useDeleteCronJobMutation();
  const jobs = useMemo(() => data ?? [], [data]);

  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'ALL' | HttpMethod>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<CronJob | null>(null);
  // Targets stay set after a modal closes so its exit animation keeps its content.
  const [logsJob, setLogsJob] = useState<CronJob | null>(null);
  const [logsOpen, setLogsOpen] = useState(false);
  // `?logs=<id>` (failure alerts link here) opens that job's runs once the list has loaded.
  const [params, setParams] = useSearchParams();
  const linkedLogsId = params.get('logs');
  const refetchedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!linkedLogsId || !data || isFetching) {
      return;
    }
    const job = data.find((j) => String(j.id) === linkedLogsId);
    if (!job && refetchedFor.current !== linkedLogsId) {
      // The cached list can be older than the job.
      refetchedFor.current = linkedLogsId;
      void refetch();
      return;
    }
    if (job) {
      setLogsJob(job);
      setLogsOpen(true);
    }
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('logs');
        return next;
      },
      { replace: true }
    );
  }, [linkedLogsId, data, isFetching, refetch, setParams]);
  const [deletingJob, setDeletingJob] = useState<CronJob | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // The list the server said "limit reached" against; any new list (e.g. after a delete) clears it.
  const [limitHitOn, setLimitHitOn] = useState<CronJob[] | null>(null);
  const [flashId, setFlashId] = useState<number | null>(null);
  const [pendingRuns, setPendingRuns] = useState<Record<number, PendingRun>>({});

  const scope = useRef<HTMLDivElement>(null);
  const statsRef = useRef<HTMLDListElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const flashed = useRef<number | null>(null);
  const snapshots = useRef<Map<number, RowSnapshot> | null>(null);
  const collapse = useRef<{ ids: string[]; height: number } | null>(null);

  const togglingId = toggleState.isLoading ? (toggleState.originalArgs ?? null) : null;
  const runningId = runState.isLoading ? (runState.originalArgs ?? null) : null;

  const limit =
    !isSelfHosted && user?.cron_job_limit !== null && user?.cron_job_limit !== undefined
      ? user.cron_job_limit
      : null;
  const serverLimitHit = !!data && limitHitOn === data;
  const limitReached = (limit !== null && jobs.length >= limit) || serverLimitHit;

  const stats = useMemo(() => {
    const active = jobs.filter((j) => j.is_enabled).length;
    return {
      total: jobs.length,
      active,
      paused: jobs.length - active,
      failing: jobs.filter((j) => j.is_enabled && j.last_status === 'FAILURE').length,
    };
  }, [jobs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      if (
        q &&
        !job.title.toLowerCase().includes(q) &&
        !job.url.toLowerCase().includes(q) &&
        !job.schedule.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (methodFilter !== 'ALL' && job.method !== methodFilter) {
        return false;
      }
      switch (statusFilter) {
        case 'active':
          return job.is_enabled;
        case 'paused':
          return !job.is_enabled;
        case 'failing':
          return job.last_status === 'FAILURE';
        default:
          return true;
      }
    });
  }, [jobs, search, methodFilter, statusFilter]);

  // Manual runs still waiting for their result (the job's last run has not changed yet).
  const waitingKey = jobs
    .filter((j) => {
      const p = pendingRuns[j.id];
      return p && p.polls < RUN_MAX_POLLS && j.last_run_at === p.since;
    })
    .map((j) => j.id)
    .join(',');
  const waiting = useMemo(
    () => new Set(waitingKey ? waitingKey.split(',').map(Number) : []),
    [waitingKey]
  );

  // The worker runs the job in the background: refetch until the new run lands (or give up).
  useEffect(() => {
    if (!waitingKey) {
      return;
    }
    const timer = window.setTimeout(() => {
      refetch();
      setPendingRuns((prev) => {
        const next = { ...prev };
        waiting.forEach((id) => {
          if (next[id]) {
            next[id] = { ...next[id], polls: next[id].polls + 1 };
          }
        });
        return next;
      });
    }, RUN_POLL_MS);
    return () => window.clearTimeout(timer);
  }, [waitingKey, waiting, pendingRuns, refetch]);

  useStaggerIn(statsRef, '[data-stat]', jobs.length > 0, { y: 10, stagger: 0.06 });

  // A new job's row slides in with a marker so the user sees where it landed. Creating
  // refetches the list, so this waits until the row is rendered.
  const { contextSafe } = useGSAP(
    () => {
      if (flashId === null || flashed.current === flashId || !scope.current) {
        return;
      }
      const row = scope.current.querySelector<HTMLElement>(`[data-row-id="${flashId}"]`);
      const mark = row?.querySelector<HTMLElement>('[data-flash]');
      if (!row || !mark) {
        return;
      }
      flashed.current = flashId;
      if (motion.reduced()) {
        gsap.set(mark, { opacity: 1 });
        gsap.set(mark, { opacity: 0, delay: 2 });
        return;
      }
      gsap
        .timeline()
        .fromTo(row, { opacity: 0, y: -6 }, { opacity: 1, y: 0, duration: DUR.enter })
        .fromTo(
          mark,
          { opacity: 1, scaleY: 0 },
          { scaleY: 1, duration: DUR.enter, ease: EASE.out },
          0
        )
        .to(mark, { opacity: 0, duration: 0.6 }, '+=1.6');
    },
    { scope, dependencies: [flashId, filtered] }
  );

  // Rows answer changes in the data: a fresh run flips the last-run cell, a pause/resume (or
  // a new failing state) pops the state badge, and rows below a deleted one glide up.
  useGSAP(
    () => {
      const root = scope.current;
      const before = snapshots.current;
      snapshots.current = new Map(
        jobs.map((j) => [
          j.id,
          { lastRun: j.last_run_at, enabled: j.is_enabled, status: j.last_status },
        ])
      );
      const closing = collapse.current;
      collapse.current = null;
      if (!root || !before || motion.reduced()) {
        return;
      }

      jobs.forEach((job) => {
        const prev = before.get(job.id);
        const row = root.querySelector<HTMLElement>(`[data-row-id="${job.id}"]`);
        if (!prev || !row) {
          return;
        }
        const lastRunCell = row.querySelector('[data-last-run]');
        const stateBadge = row.querySelector('[data-state-badge]');
        if (prev.lastRun !== job.last_run_at && lastRunCell) {
          gsap.fromTo(
            lastRunCell,
            { rotationX: -80, opacity: 0, transformPerspective: 400, transformOrigin: '50% 0%' },
            {
              rotationX: 0,
              opacity: 1,
              duration: 0.5,
              ease: 'back.out(1.4)',
              clearProps: 'transform,opacity',
            }
          );
        }
        if ((prev.enabled !== job.is_enabled || prev.status !== job.last_status) && stateBadge) {
          gsap.fromTo(
            stateBadge,
            { scale: 0.8 },
            { scale: 1, duration: 0.42, ease: 'back.out(2.4)', clearProps: 'transform' }
          );
        }
      });

      if (closing && closing.ids.length > 0) {
        const below = closing.ids
          .map((id) => root.querySelector<HTMLElement>(`[data-row-id="${id}"]`))
          .filter((el): el is HTMLElement => !!el);
        // Clip the glide inside the table so it never adds a scrollbar.
        const wrapper = below[0]?.closest('table')?.parentElement;
        if (below.length === 0 || !wrapper) {
          return;
        }
        gsap.set(wrapper, { overflowY: 'hidden' });
        gsap.fromTo(
          below,
          { y: closing.height },
          {
            y: 0,
            duration: DUR.enter + 0.06,
            ease: EASE.out,
            clearProps: 'transform',
            onComplete: () => {
              gsap.set(wrapper, { clearProps: 'overflowY' });
            },
          }
        );
      }
    },
    { scope, dependencies: [jobs] }
  );

  // While a manual run is queued, the row's marker pulses amber (in flight).
  useGSAP(
    () => {
      const root = scope.current;
      if (!root || waiting.size === 0) {
        return;
      }
      waiting.forEach((id) => {
        const mark = root.querySelector<HTMLElement>(`[data-row-id="${id}"] [data-pulse]`);
        if (!mark) {
          return;
        }
        if (motion.reduced()) {
          gsap.set(mark, { opacity: 1 });
          return;
        }
        gsap.fromTo(
          mark,
          { opacity: 0.2, scaleY: 0.5 },
          { opacity: 1, scaleY: 1, duration: 0.6, ease: EASE.inOut, repeat: -1, yoyo: true }
        );
      });
    },
    { scope, dependencies: [waiting, filtered], revertOnUpdate: true }
  );

  // Search and filters crossfade the results instead of snapping.
  const filterKey = `${search.trim().toLowerCase()}|${methodFilter}|${statusFilter}`;
  const resultKey = filtered.map((j) => j.id).join(',');
  const lastView = useRef({ filterKey, resultKey });
  useGSAP(
    () => {
      const prev = lastView.current;
      lastView.current = { filterKey, resultKey };
      if (prev.filterKey === filterKey || prev.resultKey === resultKey) {
        return;
      }
      if (!results.current || motion.reduced()) {
        return;
      }
      gsap.fromTo(
        results.current,
        { opacity: 0.3, y: 6 },
        {
          opacity: 1,
          y: 0,
          duration: DUR.enter,
          ease: EASE.out,
          overwrite: 'auto',
          clearProps: 'opacity,transform',
        }
      );
    },
    { dependencies: [filterKey, resultKey] }
  );

  /** Fades the deleted row out, then removes it (optimistically) so the rows below glide up. */
  const exitRow = contextSafe((id: number, done: () => void) => {
    const row = scope.current?.querySelector<HTMLElement>(`[data-row-id="${id}"]`);
    if (!row || motion.reduced()) {
      done();
      return;
    }
    const below: string[] = [];
    for (let el = row.nextElementSibling; el; el = el.nextElementSibling) {
      const rowId = el.getAttribute('data-row-id');
      if (rowId) {
        below.push(rowId);
      }
    }
    const height = row.getBoundingClientRect().height;
    gsap.to(row, {
      opacity: 0,
      scale: 0.98,
      duration: DUR.exit,
      ease: EASE.in,
      // Let the confirm dialog start closing first so the exit is visible.
      delay: 0.1,
      onComplete: () => {
        collapse.current = { ids: below, height };
        done();
      },
    });
  });

  const openCreate = () => {
    if (limitReached) {
      toast.error(`You have used all ${limit ?? ''} cron jobs. Ask an admin to raise your limit.`);
      return;
    }
    setEditingJob(null);
    setEditorOpen(true);
  };

  const openLogs = (job: CronJob) => {
    setLogsJob(job);
    setLogsOpen(true);
  };

  const openDelete = (job: CronJob) => {
    setDeletingJob(job);
    setDeleteOpen(true);
  };

  const openEdit = (job: CronJob) => {
    setEditingJob(job);
    setEditorOpen(true);
  };

  // Edits are written into the cache by the mutation; a created job arrives with the refetch.
  const handleSaved = (saved: CronJob, created: boolean) => {
    if (created) {
      setFlashId(saved.id);
    }
  };

  const handleToggle = async (job: CronJob) => {
    try {
      // Optimistic: the badge flips (and pops) at once, and rolls back on error.
      const updated = await toggleCronJob(job.id).unwrap();
      toast.success(updated.is_enabled ? 'Cron job resumed' : 'Cron job paused');
    } catch (err) {
      if (!isCancelledError(err)) {
        toast.error(getApiErrorMessage(err, 'Could not change the cron job. Try again.'));
      }
    }
  };

  const handleRunNow = async (job: CronJob) => {
    try {
      await runCronJobNow(job.id).unwrap();
      toast.success(`Run queued for ${job.title}`);
      setPendingRuns((prev) => ({ ...prev, [job.id]: { since: job.last_run_at, polls: 0 } }));
    } catch (err) {
      if (!isCancelledError(err)) {
        toast.error(getApiErrorMessage(err, 'Could not start the run. Try again.'));
      }
    }
  };

  const handleDelete = () => {
    if (!deletingJob) {
      return;
    }
    const { id } = deletingJob;
    setDeleteOpen(false);
    exitRow(id, async () => {
      try {
        // Optimistic: removed from the list at once, restored if the server refuses.
        await deleteCronJob(id).unwrap();
        toast.success('Cron job deleted');
      } catch (err) {
        if (!isCancelledError(err)) {
          toast.error(getApiErrorMessage(err, 'Could not delete the cron job. Try again.'));
        }
      }
    });
  };

  const filtersActive = search.trim() !== '' || methodFilter !== 'ALL' || statusFilter !== 'all';

  return (
    <div ref={scope}>
      <PageHeader
        title={
          <span className="inline-flex items-center gap-3">
            Cron jobs
            {isFetching && !!data && (
              <Spinner size={16} className="text-ink-muted" label="Refreshing" />
            )}
          </span>
        }
        description="Call any HTTP endpoint on a schedule. Every run is logged with its status code, timing and response."
        actions={
          <>
            {limit !== null && (
              <span className={cn('tabular text-sm', limitReached ? 'text-bad' : 'text-ink-muted')}>
                {jobs.length} of {limit} used
              </span>
            )}
            <Button
              icon={<RiAddLine size={18} />}
              onClick={openCreate}
              disabled={limitReached}
              title={limitReached ? 'Cron job limit reached' : undefined}
            >
              Create cron job
            </Button>
          </>
        }
      />

      {limitReached && (
        <Callout tone="signal" title="Cron job limit reached" className="mb-6">
          You are using {limit !== null ? `all ${limit}` : 'all your'} cron jobs. Delete one you no
          longer need, or ask a super admin to raise your limit.
        </Callout>
      )}

      {isError && !isFetching && (
        <Callout
          tone="bad"
          className="mb-6"
          action={
            <Button size="sm" variant="secondary" onClick={() => refetch()}>
              Retry
            </Button>
          }
        >
          {getApiErrorMessage(
            error,
            data ? 'Could not refresh your cron jobs.' : 'Could not load your cron jobs.'
          )}
        </Callout>
      )}

      {jobs.length > 0 && (
        <dl
          ref={statsRef}
          className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-4"
        >
          {(
            [
              ['Total', stats.total, 'text-ink'],
              ['Active', stats.active, 'text-ink'],
              ['Paused', stats.paused, 'text-ink'],
              ['Failing', stats.failing, stats.failing > 0 ? 'text-bad' : 'text-ink'],
            ] as const
          ).map(([label, value, tone]) => (
            <div key={label} data-stat className="bg-surface px-5 py-4">
              <dt className="text-xs font-semibold text-ink-muted">{label}</dt>
              <dd className="mt-1">
                <CountUp value={value} className={cn('text-xl font-extrabold', tone)} />
              </dd>
            </div>
          ))}
        </dl>
      )}

      <Panel>
        {jobs.length > 0 && (
          <div className="flex flex-col gap-3 border-b border-line px-4 py-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <RiSearchLine
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
              />
              <Input
                type="search"
                aria-label="Search cron jobs"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, URL or schedule"
                className="pl-9"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                aria-label="Filter by method"
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value as 'ALL' | HttpMethod)}
                className="w-36"
              >
                <option value="ALL">All methods</option>
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
              <Segmented
                label="Filter by state"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'active', label: 'Active' },
                  { value: 'paused', label: 'Paused' },
                  { value: 'failing', label: 'Failing' },
                ]}
              />
            </div>
          </div>
        )}

        <div ref={results}>
          {!data && !isError ? (
            <LoadingBlock size="sm" label="Loading cron jobs" className="min-h-[16rem]" />
          ) : jobs.length === 0 ? (
            <EmptyState
              icon={<RiTimerLine size={20} />}
              title="No cron jobs yet"
              description="Schedule a health check, a cache warm-up or a webhook. Vibe Message calls it on time and keeps the response."
              action={
                !isError && (
                  <Button
                    icon={<RiAddLine size={18} />}
                    onClick={openCreate}
                    disabled={limitReached}
                  >
                    Create cron job
                  </Button>
                )
              }
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="No cron jobs match"
              description="Change the search or filters to see more jobs."
              action={
                filtersActive && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setSearch('');
                      setMethodFilter('ALL');
                      setStatusFilter('all');
                    }}
                  >
                    Clear filters
                  </Button>
                )
              }
            />
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>Job</TH>
                  <TH className="hidden md:table-cell">Schedule</TH>
                  <TH className="hidden sm:table-cell">Last run</TH>
                  <TH>State</TH>
                  <TH className="text-right">
                    <span className="sr-only">Actions</span>
                  </TH>
                </TR>
              </THead>
              <TBody>
                {filtered.map((job) => (
                  <TR key={job.id} data-row-id={job.id}>
                    <TD className="relative max-w-[16rem] sm:max-w-[19rem]">
                      <span
                        data-flash
                        aria-hidden
                        className="absolute inset-y-1.5 left-0 w-[3px] origin-top rounded-r bg-primary opacity-0"
                      />
                      <span
                        data-pulse
                        aria-hidden
                        className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-signal opacity-0"
                      />
                      <button
                        type="button"
                        onClick={() => openLogs(job)}
                        className="block max-w-full truncate text-left font-semibold text-ink hover:text-primary"
                        title="View runs"
                      >
                        {job.title}
                      </button>
                      <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-ink-muted">
                        <span className="shrink-0 font-mono text-2xs font-semibold text-ink-soft">
                          {job.method}
                        </span>
                        <span className="truncate font-mono">{job.url}</span>
                      </p>
                      <p className="mt-0.5 truncate font-mono text-2xs text-ink-muted md:hidden">
                        {job.schedule}
                      </p>
                    </TD>
                    <TD className="hidden max-w-[12rem] md:table-cell xl:max-w-[15rem]">
                      <p className="font-mono text-xs text-ink">{job.schedule}</p>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        {describeCron(job.schedule, job.timezone)}
                      </p>
                    </TD>
                    <TD className="hidden whitespace-nowrap sm:table-cell">
                      <div data-last-run>
                        {waiting.has(job.id) && (
                          <Badge tone="signal" dot live className="mb-1">
                            Run queued
                          </Badge>
                        )}
                        {job.last_run_at ? (
                          <div className="flex flex-col items-start gap-1">
                            <span className="flex items-center gap-2">
                              <RunResultBadge
                                status={job.last_status}
                                statusCode={job.last_status_code}
                              />
                              {job.last_duration_ms !== null && (
                                <span className="tabular text-xs text-ink-muted">
                                  {job.last_duration_ms} ms
                                </span>
                              )}
                            </span>
                            <span
                              className="text-xs text-ink-muted"
                              title={new Date(job.last_run_at).toLocaleString()}
                            >
                              {formatRelative(job.last_run_at)}
                            </span>
                          </div>
                        ) : (
                          !waiting.has(job.id) && (
                            <span className="text-xs text-ink-muted">Not run yet</span>
                          )
                        )}
                      </div>
                    </TD>
                    <TD className="whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        <span data-state-badge className="inline-flex">
                          <JobStateBadge job={job} />
                        </span>
                        {job.consecutive_failures > 0 && (
                          <span className="tabular text-2xs text-bad">
                            {job.consecutive_failures} failed in a row
                          </span>
                        )}
                      </div>
                    </TD>
                    <TD className="whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<RiPlayLine size={14} />}
                          loading={runningId === job.id}
                          onClick={() => handleRunNow(job)}
                        >
                          Run now
                        </Button>
                        <Menu
                          trigger={(p) => (
                            <IconButton {...p} label={`More actions for ${job.title}`} size="sm">
                              <RiMore2Line size={18} />
                            </IconButton>
                          )}
                          items={[
                            {
                              label: 'View runs',
                              icon: <RiHistoryLine size={16} />,
                              onSelect: () => openLogs(job),
                            },
                            {
                              label: 'Edit',
                              icon: <RiEditLine size={16} />,
                              onSelect: () => openEdit(job),
                            },
                            {
                              label: job.is_enabled ? 'Pause' : 'Resume',
                              icon: job.is_enabled ? (
                                <RiPauseLine size={16} />
                              ) : (
                                <RiPlayLine size={16} />
                              ),
                              disabled: togglingId === job.id,
                              onSelect: () => handleToggle(job),
                            },
                            {
                              label: 'Delete',
                              icon: <RiDeleteBinLine size={16} />,
                              tone: 'danger',
                              separated: true,
                              onSelect: () => openDelete(job),
                            },
                          ]}
                        />
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </div>
      </Panel>

      <CronJobEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        onSaved={handleSaved}
        onLimitReached={() => setLimitHitOn(data ?? null)}
        editingJob={editingJob}
      />

      <CronJobLogsModal open={logsOpen} onClose={() => setLogsOpen(false)} job={logsJob} />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title="Delete cron job"
        description={
          <>
            <strong className="text-ink">{deletingJob?.title}</strong> stops running and its run
            history is deleted. This cannot be undone.
          </>
        }
        confirmLabel="Delete cron job"
      />
    </div>
  );
};
