import React, { useRef } from 'react';
import type { User } from '@/types';
import {
  Avatar,
  Badge,
  StatusBadge,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
  statusTone,
} from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';
import { UserActionsMenu, type UserActionHandlers } from './UserActionsMenu';

const barTone = {
  ok: 'bg-ok',
  bad: 'bg-bad',
  signal: 'bg-signal',
  primary: 'bg-primary',
  neutral: 'bg-ink-muted',
} as const;

const formatDate = (iso?: string) => {
  if (!iso) {
    return '-';
  }
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '-'
    : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const Limit: React.FC<{ value: number | null }> = ({ value }) =>
  value === null ? (
    <span className="text-ink-muted">Unlimited</span>
  ) : (
    <span className="tabular font-semibold">{value}</span>
  );

interface UsersTableProps extends UserActionHandlers {
  users: User[];
  currentUserId?: number;
  isSelfHosted: boolean;
  busyId: number | null;
}

/**
 * Users with status, role, license and limits. When a user's status changes (approve, ban,
 * unban) the row answers with a short accent bar and a pop of the new status badge.
 */
export const UsersTable: React.FC<UsersTableProps> = ({
  users,
  currentUserId,
  isSelfHosted,
  busyId,
  ...handlers
}) => {
  const root = useRef<HTMLDivElement>(null);
  const seen = useRef(new Map<number, string>());

  useGSAP(
    () => {
      const changed: number[] = [];
      for (const u of users) {
        const before = seen.current.get(u.id);
        if (before && before !== u.status) {
          changed.push(u.id);
        }
        seen.current.set(u.id, u.status);
      }
      if (!changed.length || motion.reduced() || !root.current) {
        return;
      }
      for (const id of changed) {
        const row = root.current.querySelector(`[data-user-row="${id}"]`);
        const bar = row?.querySelector('[data-flash]');
        const badge = row?.querySelector('[data-status]');
        if (bar) {
          gsap
            .timeline()
            .fromTo(
              bar,
              { opacity: 0, scaleY: 0.3 },
              { opacity: 1, scaleY: 1, duration: DUR.enter, ease: EASE.out }
            )
            .to(bar, { opacity: 0, duration: 0.5, ease: EASE.in }, '+=0.9');
        }
        if (badge) {
          gsap.fromTo(badge, { scale: 0.82 }, { scale: 1, duration: 0.32, ease: EASE.spring });
        }
      }
    },
    { dependencies: [users], scope: root }
  );

  return (
    <div ref={root}>
      <Table>
        <THead>
          <tr>
            <TH className="pl-5">User</TH>
            <TH>Status</TH>
            <TH>Role</TH>
            {!isSelfHosted && <TH className="hidden md:table-cell">License</TH>}
            <TH className="hidden sm:table-cell">App limit</TH>
            <TH className="hidden sm:table-cell">Cron job limit</TH>
            <TH className="hidden lg:table-cell">Joined</TH>
            <TH className="w-12 pr-4">
              <span className="sr-only">Actions</span>
            </TH>
          </tr>
        </THead>
        <TBody>
          {users.map((u) => {
            const isSelf = u.id === currentUserId;
            return (
              <TR key={u.id} data-user-row={u.id}>
                <TD className="relative pl-5">
                  <span
                    data-flash
                    aria-hidden
                    className={cn(
                      'pointer-events-none absolute inset-y-2 left-0 w-[3px] rounded-full opacity-0',
                      barTone[statusTone(u.status)]
                    )}
                  />
                  <div className="flex min-w-[14rem] items-center gap-3">
                    <Avatar name={u.name} email={u.email} size={32} />
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 truncate font-semibold text-ink">
                        <span className="truncate">{u.name}</span>
                        {isSelf && <span className="text-2xs font-medium text-ink-muted">You</span>}
                      </p>
                      <p className="truncate text-xs text-ink-muted">{u.email}</p>
                    </div>
                  </div>
                </TD>
                <TD>
                  <span data-status className="inline-block">
                    <StatusBadge status={u.status} />
                  </span>
                </TD>
                <TD>
                  {u.role === 'SUPER_ADMIN' ? (
                    <Badge tone="primary">Super admin</Badge>
                  ) : (
                    <span className="text-sm text-ink-soft">Admin</span>
                  )}
                </TD>
                {!isSelfHosted && (
                  <TD className="hidden md:table-cell">
                    {u.enterprise_key ? (
                      <Badge tone="ok" dot>
                        Active
                      </Badge>
                    ) : u.enterprise_key_requested ? (
                      <Badge tone="signal" dot live>
                        Requested
                      </Badge>
                    ) : (
                      <span className="text-ink-muted">-</span>
                    )}
                  </TD>
                )}
                <TD className="hidden sm:table-cell">
                  <Limit value={u.app_limit} />
                </TD>
                <TD className="hidden sm:table-cell">
                  <Limit value={u.cron_job_limit} />
                </TD>
                <TD className="tabular hidden whitespace-nowrap text-ink-soft lg:table-cell">
                  {formatDate(u.created_at)}
                </TD>
                <TD className="pr-4 text-right">
                  <UserActionsMenu
                    user={u}
                    isSelf={isSelf}
                    isSelfHosted={isSelfHosted}
                    disabled={busyId === u.id}
                    {...handlers}
                  />
                </TD>
              </TR>
            );
          })}
        </TBody>
      </Table>
    </div>
  );
};
