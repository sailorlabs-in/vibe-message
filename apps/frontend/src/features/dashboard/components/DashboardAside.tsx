import React from 'react';
import { Link } from 'react-router-dom';
import { Badge, ButtonLink, Panel, PanelHeader, Skeleton, StatusBadge } from '@/components/ui';
import { cn } from '@/utils/cn';
import type { User } from '@/types';

/** One "used of limit" line with a thin meter. `limit` null = unlimited. */
const UsageMeter: React.FC<{
  label: string;
  /** null = loading, 'error' = could not be loaded. */
  used: number | null | 'error';
  limit: number | null;
  to: string;
}> = ({ label, used, limit, to }) => {
  if (used === 'error') {
    return (
      <div className="flex items-baseline justify-between gap-3 px-5 py-4">
        <Link to={to} className="text-sm font-semibold text-ink hover:text-primary">
          {label}
        </Link>
        <span className="text-sm text-ink-muted">Could not load</span>
      </div>
    );
  }
  const ratio = limit && used !== null ? Math.min(1, used / limit) : 0;
  const tone = ratio >= 1 ? 'bg-bad' : ratio >= 0.8 ? 'bg-signal' : 'bg-primary';
  return (
    <div className="px-5 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <Link to={to} className="text-sm font-semibold text-ink hover:text-primary">
          {label}
        </Link>
        {used === null ? (
          <Skeleton className="h-4 w-14" />
        ) : (
          <span className="tabular text-sm text-ink-soft">
            {limit === null ? (
              <>{used} used</>
            ) : (
              <>
                <span className={cn(ratio >= 1 && 'font-semibold text-bad')}>{used}</span> of{' '}
                {limit}
              </>
            )}
          </span>
        )}
      </div>
      {limit !== null && (
        <div
          className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-raised"
          role="meter"
          aria-label={`${label} used`}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={used ?? 0}
        >
          <div
            className={cn('h-full origin-left rounded-full', tone)}
            style={{ transform: `scaleX(${ratio})` }}
          />
        </div>
      )}
      {limit === null && <p className="mt-1 text-xs text-ink-muted">No limit.</p>}
      {limit !== null && used !== null && used >= limit && (
        <p className="mt-2 text-xs text-ink-muted">Limit reached. Ask a super admin to raise it.</p>
      )}
    </div>
  );
};

export const DashboardUsage: React.FC<{
  user: User;
  isSelfHosted: boolean;
  ownedApps: number | null;
  cronJobs: number | null | 'error';
}> = ({ user, isSelfHosted, ownedApps, cronJobs }) => (
  <Panel>
    <PanelHeader
      title="Usage"
      description={
        isSelfHosted ? 'Self-hosted installs have no limits.' : 'Apps you own and your cron jobs.'
      }
    />
    <div className="divide-y divide-line">
      <UsageMeter
        label="Apps"
        used={ownedApps}
        limit={isSelfHosted ? null : user.app_limit}
        to="/apps"
      />
      <UsageMeter
        label="Cron jobs"
        used={cronJobs}
        limit={isSelfHosted ? null : user.cron_job_limit}
        to="/cron-jobs"
      />
    </div>
  </Panel>
);

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex items-center justify-between gap-3 px-5 py-3">
    <dt className="text-sm text-ink-muted">{label}</dt>
    <dd className="min-w-0 text-right text-sm text-ink">{children}</dd>
  </div>
);

export const DashboardAccount: React.FC<{ user: User; isSelfHosted: boolean }> = ({
  user,
  isSelfHosted,
}) => {
  const isSuper = user.role === 'SUPER_ADMIN';
  return (
    <Panel>
      <PanelHeader
        title="Account"
        actions={
          <Link to="/profile" className="text-sm font-semibold text-primary hover:underline">
            Settings
          </Link>
        }
      />
      <dl className="divide-y divide-line">
        <Row label="Role">
          <Badge tone="primary">{isSuper ? 'Super admin' : 'Admin'}</Badge>
        </Row>
        <Row label="Status">
          <StatusBadge status={user.status} />
        </Row>
        <Row label="Retention control">
          {user.can_manage_retention || isSuper ? 'Allowed' : 'Not allowed'}
        </Row>
        {isSelfHosted ? (
          <Row label="Edition">Self-hosted</Row>
        ) : (
          <Row label="Enterprise license">
            {user.enterprise_key ? (
              <Badge tone="ok" dot>
                Licensed
              </Badge>
            ) : user.enterprise_key_requested ? (
              <Badge tone="signal" dot>
                Requested
              </Badge>
            ) : (
              <Link to="/profile" className="font-semibold text-primary hover:underline">
                Request one
              </Link>
            )}
          </Row>
        )}
      </dl>
    </Panel>
  );
};

export const DashboardAdmin: React.FC<{ pendingUsers: number | null }> = ({ pendingUsers }) => (
  <Panel>
    <PanelHeader title="Administration" />
    <div className="space-y-4 px-5 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-ink-muted">Sign-ups waiting for approval</span>
        {pendingUsers === null ? (
          <Skeleton className="h-5 w-8" />
        ) : (
          <span
            className={cn(
              'tabular text-lg font-extrabold',
              pendingUsers > 0 ? 'text-signal-ink' : 'text-ink'
            )}
          >
            {pendingUsers}
          </span>
        )}
      </div>
      <ButtonLink
        to="/super/users"
        variant={pendingUsers ? 'primary' : 'secondary'}
        size="sm"
        className="w-full"
      >
        {pendingUsers ? 'Review sign-ups' : 'Manage users'}
      </ButtonLink>
    </div>
  </Panel>
);
