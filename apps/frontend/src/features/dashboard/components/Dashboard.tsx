import React, { useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RiAddLine, RiApps2Line } from '@remixicon/react';
import {
  Badge,
  Button,
  ButtonLink,
  Callout,
  CountUp,
  EmptyState,
  LoadingBlock,
  PageHeader,
  Panel,
  PanelHeader,
  Skeleton,
  Spinner,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
  useStaggerIn,
} from '@/components/ui';
import { cn } from '@/utils/cn';
import { useAppSelector } from '@/store/store';
import { useSystem } from '@/context/SystemContext';
import { ORIGINAL_DOCS_URL } from '@/constants/config';
import { describeCron } from '@/features/cron-jobs/utils/cronHelper';
import { STATS_APP_CAP, useDashboardData } from '@/features/dashboard/hooks/useDashboardData';
import { DashboardChecklist, type ChecklistStep } from './DashboardChecklist';
import { DashboardAccount, DashboardAdmin, DashboardUsage } from './DashboardAside';

const RECENT_APPS = 5;

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** One headline number. Renders a skeleton until its data arrives, then counts up once. */
const Stat: React.FC<{
  label: string;
  /** null = loading, 'error' = could not be loaded. */
  value: number | null | 'error';
  note?: React.ReactNode;
  to?: string;
}> = ({ label, value, note, to }) => (
  <div data-stat className="bg-surface px-5 py-5">
    <dt className="text-sm font-semibold text-ink-soft">
      {to ? (
        <Link to={to} className="hover:text-primary">
          {label}
        </Link>
      ) : (
        label
      )}
    </dt>
    <dd className="mt-2">
      {value === null ? (
        <Skeleton className="h-9 w-16" />
      ) : value === 'error' ? (
        <span className="text-3xl font-extrabold text-ink-muted">n/a</span>
      ) : (
        <CountUp value={value} className="text-3xl font-extrabold text-ink" />
      )}
      {note && <p className="mt-1 text-xs text-ink-muted">{note}</p>}
    </dd>
  </div>
);

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAppSelector((state) => state.auth);
  const { isSelfHosted } = useSystem();
  const isSuper = user?.role === 'SUPER_ADMIN';
  const {
    apps,
    appsLoaded,
    appsFailed,
    counts,
    totals,
    cronJobs,
    cronJobsFailed,
    warnings,
    pendingUsers,
    isFetching,
    error,
    retry,
  } = useDashboardData(isSuper);
  const statsRef = useRef<HTMLDListElement>(null);
  const failingRef = useRef<HTMLUListElement>(null);

  const ownedApps = apps.filter((a) => a.user_id === user?.id).length;
  const activeApps = apps.filter((a) => a.is_active).length;
  const appLimit =
    !isSelfHosted && user?.app_limit !== null && user?.app_limit !== undefined
      ? user.app_limit
      : null;
  const appLimitReached = appLimit !== null && ownedApps >= appLimit;

  const failingJobs = (cronJobs ?? []).filter((j) => j.is_enabled && j.last_status === 'FAILURE');
  const activeJobs = (cronJobs ?? []).filter((j) => j.is_enabled).length;
  const partialStats = apps.length > STATS_APP_CAP;

  const docsUrl = isSelfHosted ? ORIGINAL_DOCS_URL : '/docs';
  const firstApp = apps[0];
  const steps: ChecklistStep[] = [
    {
      title: 'Create an app',
      description: 'An app gives you an app ID, a public key for the browser and a secret key.',
      done: apps.length > 0,
      action: { label: 'Create app', to: '/apps?create=true' },
    },
    {
      title: 'Register a browser with the SDK',
      description:
        'Install the vibe-message package, run npx vibe-message init, and register a device for one of your users.',
      done: (totals?.devices ?? 0) > 0,
      action: { label: 'Read the guide', to: docsUrl, external: isSelfHosted },
    },
    {
      title: 'Send your first notification',
      description: 'Send from the app’s composer, or from your server with the secret key.',
      done: (totals?.notifications ?? 0) > 0,
      action: firstApp ? { label: 'Open app', to: `/apps/${firstApp.public_app_id}` } : undefined,
    },
  ];
  const showChecklist = appsLoaded && totals !== null && steps.some((s) => !s.done);

  const firstName = user?.name?.split(' ')[0];

  // The four headline cards rise in one after another once the apps arrive; failing jobs follow.
  useStaggerIn(statsRef, '[data-stat]', appsLoaded || appsFailed, { y: 10, stagger: 0.07 });
  useStaggerIn(failingRef, 'li', failingJobs.length > 0, { y: 6 });

  return (
    <div>
      <PageHeader
        title={
          <span className="inline-flex items-center gap-3">
            Overview
            {isFetching && appsLoaded && (
              <Spinner size={16} className="text-ink-muted" label="Refreshing" />
            )}
          </span>
        }
        description={
          firstName
            ? `Welcome back, ${firstName}. Here is what your apps and cron jobs are doing.`
            : 'Here is what your apps and cron jobs are doing.'
        }
        actions={
          appLimitReached ? (
            <ButtonLink to="/apps" variant="secondary">
              Manage apps
            </ButtonLink>
          ) : (
            <ButtonLink to="/apps?create=true" icon={<RiAddLine size={18} />}>
              Create app
            </ButtonLink>
          )
        }
      />

      {error && (
        <Callout
          tone="bad"
          className="mb-6"
          action={
            <Button size="sm" variant="secondary" onClick={retry}>
              Retry
            </Button>
          }
        >
          {error}
        </Callout>
      )}

      {warnings.length > 0 && (
        <Callout
          tone="signal"
          title={
            warnings.length === 1
              ? 'Message from an administrator'
              : 'Messages from an administrator'
          }
          className="mb-6"
        >
          <ul className="space-y-1.5">
            {warnings.slice(0, 3).map((w) => (
              <li key={w.id}>
                <span className="text-ink">{w.message}</span>{' '}
                <span className="whitespace-nowrap text-xs text-ink-muted">
                  {formatDate(w.created_at)}
                </span>
              </li>
            ))}
          </ul>
          {warnings.length > 3 && (
            <p className="mt-1.5 text-xs text-ink-muted">
              And {warnings.length - 3} earlier {warnings.length - 3 === 1 ? 'message' : 'messages'}
              .
            </p>
          )}
        </Callout>
      )}

      <dl
        ref={statsRef}
        className="mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-line bg-line lg:grid-cols-4"
      >
        <Stat
          label="Apps"
          to="/apps"
          value={appsFailed ? 'error' : appsLoaded ? apps.length : null}
          note={appsLoaded && apps.length > 0 ? `${activeApps} active` : undefined}
        />
        <Stat
          label="Devices"
          value={appsFailed ? 'error' : totals ? totals.devices : null}
          note={partialStats ? `Newest ${STATS_APP_CAP} apps` : 'Active browsers registered'}
        />
        <Stat
          label="Notifications"
          value={appsFailed ? 'error' : totals ? totals.notifications : null}
          note={partialStats ? `Newest ${STATS_APP_CAP} apps` : 'Sent across your apps'}
        />
        <Stat
          label="Cron jobs"
          to="/cron-jobs"
          value={cronJobsFailed ? 'error' : cronJobs ? cronJobs.length : null}
          note={
            cronJobsFailed ? (
              'Could not load'
            ) : failingJobs.length > 0 ? (
              <span className="font-semibold text-bad">{failingJobs.length} failing</span>
            ) : cronJobs && cronJobs.length > 0 ? (
              `${activeJobs} active`
            ) : undefined
          }
        />
      </dl>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          {showChecklist && <DashboardChecklist steps={steps} />}

          {failingJobs.length > 0 && (
            <Panel>
              <PanelHeader
                title="Cron jobs failing"
                description="Their last run returned an error or timed out."
                actions={
                  <Link
                    to="/cron-jobs"
                    className="text-sm font-semibold text-primary hover:underline"
                  >
                    Open cron jobs
                  </Link>
                }
              />
              <ul ref={failingRef} className="divide-y divide-line">
                {failingJobs.slice(0, 5).map((job) => (
                  <li key={job.id} className="flex items-center justify-between gap-4 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{job.title}</p>
                      <p className="truncate text-xs text-ink-muted">
                        {describeCron(job.schedule, job.timezone)}
                      </p>
                    </div>
                    <Badge tone="bad" dot>
                      {job.last_status_code && job.last_status_code > 0
                        ? job.last_status_code
                        : 'Timeout'}
                    </Badge>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          <Panel>
            <PanelHeader
              title="Recent apps"
              actions={
                apps.length > 0 && (
                  <Link to="/apps" className="text-sm font-semibold text-primary hover:underline">
                    {apps.length > RECENT_APPS ? `View all ${apps.length}` : 'View all'}
                  </Link>
                )
              }
            />
            {appsFailed ? (
              <EmptyState
                icon={<RiApps2Line size={20} />}
                title="Apps could not be loaded"
                description="Retry above, or open the apps page."
              />
            ) : !appsLoaded ? (
              <LoadingBlock size="sm" label="Loading apps" className="min-h-[12rem]" />
            ) : apps.length === 0 ? (
              <EmptyState
                icon={<RiApps2Line size={20} />}
                title="No apps yet"
                description="Create one to get your keys. It takes a few seconds."
                action={
                  <ButtonLink to="/apps?create=true" icon={<RiAddLine size={18} />}>
                    Create app
                  </ButtonLink>
                }
              />
            ) : (
              <Table>
                <THead>
                  <TR>
                    <TH>App</TH>
                    <TH>Status</TH>
                    <TH className="hidden text-right sm:table-cell">Devices</TH>
                    <TH className="hidden text-right md:table-cell">Notifications</TH>
                    <TH className="hidden xl:table-cell">Created</TH>
                  </TR>
                </THead>
                <TBody>
                  {apps.slice(0, RECENT_APPS).map((app) => {
                    const c = counts?.[app.public_app_id];
                    return (
                      <TR
                        key={app.id}
                        interactive
                        onClick={() => navigate(`/apps/${app.public_app_id}`)}
                      >
                        <TD className="max-w-[14rem] sm:max-w-[20rem]">
                          <Link
                            to={`/apps/${app.public_app_id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="block truncate font-semibold text-ink hover:text-primary"
                          >
                            {app.name}
                          </Link>
                          <p className="mt-0.5 truncate text-xs text-ink-muted">
                            {app.user_id === user?.id ? 'Owner' : 'Shared with you'}
                          </p>
                        </TD>
                        <TD>
                          {app.is_active ? (
                            <Badge tone="ok" dot>
                              Active
                            </Badge>
                          ) : (
                            <Badge dot>Inactive</Badge>
                          )}
                        </TD>
                        <TD className="tabular hidden text-right sm:table-cell">
                          <Count value={c?.devices} loading={counts === null} />
                        </TD>
                        <TD className="tabular hidden text-right md:table-cell">
                          <Count value={c?.notifications} loading={counts === null} />
                        </TD>
                        <TD className="tabular hidden whitespace-nowrap text-xs text-ink-soft xl:table-cell">
                          {formatDate(app.created_at)}
                        </TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            )}
          </Panel>
        </div>

        {user && (
          <aside className="min-w-0 space-y-6" aria-label="Account summary">
            <DashboardUsage
              user={user}
              isSelfHosted={isSelfHosted}
              ownedApps={appsFailed ? 'error' : appsLoaded ? ownedApps : null}
              cronJobs={cronJobsFailed ? 'error' : cronJobs ? cronJobs.length : null}
            />
            {isSuper && <DashboardAdmin pendingUsers={pendingUsers} />}
            <DashboardAccount user={user} isSelfHosted={isSelfHosted} />
          </aside>
        )}
      </div>
    </div>
  );
};

const Count: React.FC<{ value?: number; loading: boolean }> = ({ value, loading }) => {
  if (loading) {
    return <Skeleton className="ml-auto h-4 w-8" />;
  }
  return (
    <span className={cn(value === undefined ? 'text-ink-muted' : 'text-ink')}>
      {value === undefined ? 'n/a' : value.toLocaleString()}
    </span>
  );
};
