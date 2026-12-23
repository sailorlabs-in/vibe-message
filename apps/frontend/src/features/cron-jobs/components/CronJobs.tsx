import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Button,
  Callout,
  ConfirmDialog,
  EmptyState,
  IconButton,
  Input,
  Menu,
  PageHeader,
  Panel,
  Segmented,
  Select,
  SkeletonRows,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';
import { useAppSelector } from '@/store/store';
import { useSystem } from '@/context/SystemContext';
import type { CronJob, HttpMethod } from '@/features/cron-jobs/types';
import { cronJobService } from '@/features/cron-jobs/utils/cronJobService';
import { describeCron } from '@/features/cron-jobs/utils/cronHelper';
import { readApiError } from '@/features/cron-jobs/utils/cronErrors';
import { CronJobEditorModal } from './CronJobEditorModal';
import { CronJobLogsModal } from './CronJobLogsModal';
import { JobStateBadge, RunResultBadge, formatRelative } from './CronJobBits';

type StatusFilter = 'all' | 'active' | 'paused' | 'failing';
const METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'];

export const CronJobs: React.FC = () => {
  const { user } = useAppSelector((state) => state.auth);
  const { isSelfHosted } = useSystem();

  const [jobs, setJobs] = useState<CronJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'ALL' | HttpMethod>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<CronJob | null>(null);
  // Targets stay set after a modal closes so its exit animation keeps its content.
  const [logsJob, setLogsJob] = useState<CronJob | null>(null);
  const [logsOpen, setLogsOpen] = useState(false);
  const [deletingJob, setDeletingJob] = useState<CronJob | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [runningId, setRunningId] = useState<number | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [serverLimitHit, setServerLimitHit] = useState(false);
  const [flashId, setFlashId] = useState<number | null>(null);

  const scope = useRef<HTMLDivElement>(null);

  const fetchJobs = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const data = await cronJobService.getCronJobs();
      setJobs(Array.isArray(data) ? data : []);
      setLoadError(null);
    } catch (err) {
      const { message, canceled } = readApiError(err, 'Could not load your cron jobs.');
      if (!canceled) {
        setLoadError(message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const limit =
    !isSelfHosted && user?.cron_job_limit !== null && user?.cron_job_limit !== undefined
      ? user.cron_job_limit
      : null;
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

  // A new job's row slides in with a marker so the user sees where it landed.
  const { contextSafe } = useGSAP(
    () => {
      if (flashId === null || !scope.current) {
        return;
      }
      const row = scope.current.querySelector<HTMLElement>(`[data-row-id="${flashId}"]`);
      const mark = row?.querySelector<HTMLElement>('[data-flash]');
      if (!row || !mark) {
        return;
      }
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
    { scope, dependencies: [flashId] }
  );

  /** Fades the row out (fast), then drops it from the list. */
  const removeRow = contextSafe((id: number) => {
    const row = scope.current?.querySelector<HTMLElement>(`[data-row-id="${id}"]`);
    const drop = () => setJobs((prev) => prev.filter((j) => j.id !== id));
    if (!row || motion.reduced()) {
      drop();
      return;
    }
    gsap.to(row, { opacity: 0, x: 12, duration: DUR.exit, ease: EASE.in, onComplete: drop });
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

  const handleSaved = (saved: CronJob, created: boolean) => {
    if (created) {
      setJobs((prev) => [saved, ...prev.filter((j) => j.id !== saved.id)]);
      setFlashId(saved.id);
    } else {
      setJobs((prev) => prev.map((j) => (j.id === saved.id ? saved : j)));
    }
  };

  const handleToggle = async (job: CronJob) => {
    setTogglingId(job.id);
    try {
      const updated = await cronJobService.toggleCronJob(job.id);
      setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
      toast.success(updated.is_enabled ? 'Cron job resumed' : 'Cron job paused');
    } catch (err) {
      toast.error(readApiError(err, 'Could not change the cron job. Try again.').message);
    } finally {
      setTogglingId(null);
    }
  };

  const handleRunNow = async (job: CronJob) => {
    setRunningId(job.id);
    try {
      await cronJobService.runCronJobNow(job.id);
      toast.success(`Run queued for ${job.title}`);
      // The worker runs it in the background; refresh once it has had time to finish.
      window.setTimeout(() => fetchJobs(true), 2500);
    } catch (err) {
      toast.error(readApiError(err, 'Could not start the run. Try again.').message);
    } finally {
      setRunningId(null);
    }
  };

  const handleDelete = async () => {
    if (!deletingJob) {
      return;
    }
    const id = deletingJob.id;
    setDeleting(true);
    try {
      await cronJobService.deleteCronJob(id);
      toast.success('Cron job deleted');
      setDeleteOpen(false);
      setServerLimitHit(false);
      removeRow(id);
    } catch (err) {
      toast.error(readApiError(err, 'Could not delete the cron job. Try again.').message);
    } finally {
      setDeleting(false);
    }
  };

  const filtersActive = search.trim() !== '' || methodFilter !== 'ALL' || statusFilter !== 'all';

  return (
    <div ref={scope}>
      <PageHeader
        title="Cron jobs"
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

      {loadError && (
        <Callout
          tone="bad"
          className="mb-6"
          action={
            <Button size="sm" variant="secondary" onClick={() => fetchJobs()}>
              Try again
            </Button>
          }
        >
          {loadError}
        </Callout>
      )}

      {jobs.length > 0 && (
        <dl className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-4">
          {(
            [
              ['Total', stats.total, 'text-ink'],
              ['Active', stats.active, 'text-ink'],
              ['Paused', stats.paused, 'text-ink'],
              ['Failing', stats.failing, stats.failing > 0 ? 'text-bad' : 'text-ink'],
            ] as const
          ).map(([label, value, tone]) => (
            <div key={label} className="bg-surface px-5 py-4">
              <dt className="text-xs font-semibold text-ink-muted">{label}</dt>
              <dd className={cn('tabular mt-1 text-xl font-extrabold', tone)}>{value}</dd>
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

        {loading && jobs.length === 0 ? (
          <SkeletonRows rows={4} />
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={<RiTimerLine size={20} />}
            title="No cron jobs yet"
            description="Schedule a health check, a cache warm-up or a webhook. Vibe Message calls it on time and keeps the response."
            action={
              !loadError && (
                <Button icon={<RiAddLine size={18} />} onClick={openCreate} disabled={limitReached}>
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
                  <TD className="relative max-w-[18rem] sm:max-w-[24rem]">
                    <span
                      data-flash
                      aria-hidden
                      className="absolute inset-y-1.5 left-0 w-[3px] origin-top rounded-r bg-primary opacity-0"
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
                  <TD className="hidden max-w-[16rem] md:table-cell">
                    <p className="font-mono text-xs text-ink">{job.schedule}</p>
                    <p className="mt-0.5 truncate text-xs text-ink-muted">
                      {describeCron(job.schedule, job.timezone)}
                    </p>
                  </TD>
                  <TD className="hidden whitespace-nowrap sm:table-cell">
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
                      <span className="text-xs text-ink-muted">Not run yet</span>
                    )}
                  </TD>
                  <TD className="whitespace-nowrap">
                    <div className="flex flex-col items-start gap-1">
                      <JobStateBadge job={job} />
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
      </Panel>

      <CronJobEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        onSaved={handleSaved}
        onLimitReached={() => setServerLimitHit(true)}
        editingJob={editingJob}
      />

      <CronJobLogsModal open={logsOpen} onClose={() => setLogsOpen(false)} job={logsJob} />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        loading={deleting}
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
