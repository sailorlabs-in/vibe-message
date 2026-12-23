import React, { useRef, useState } from 'react';
import type { User } from '@/store/api';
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

/**
 * A user's app or cron job limit. When an edit changes it, the number counts from the old
 * value to the new one with a small pop; switching to or from "Unlimited" pops the new
 * text in. The text is written by the effect so React and the tween never share a node.
 */
const Limit: React.FC<{ value: number | null }> = ({ value }) => {
  const el = useRef<HTMLSpanElement>(null);
  const prev = useRef<number | null | undefined>(undefined);

  useGSAP(
    () => {
      const node = el.current;
      const from = prev.current;
      prev.current = value;
      if (!node) {
        return;
      }
      const text = (n: number | null) => (n === null ? 'Unlimited' : String(Math.round(n)));
      const setLook = (n: number | null) => {
        node.textContent = text(n);
        node.classList.toggle('text-ink-muted', n === null);
        node.classList.toggle('font-semibold', n !== null);
      };
      if (from === undefined || from === value || motion.reduced()) {
        setLook(value);
        return;
      }
      if (from !== null && value !== null) {
        const counter = { n: from };
        setLook(from);
        gsap.to(counter, {
          n: value,
          duration: Math.min(0.9, 0.35 + Math.abs(value - from) * 0.04),
          ease: 'power2.out',
          onUpdate: () => {
            node.textContent = text(counter.n);
          },
          onComplete: () => setLook(value),
        });
      } else {
        setLook(value);
      }
      gsap.fromTo(
        node,
        { scale: 0.7, opacity: 0.4 },
        { scale: 1, opacity: 1, duration: 0.42, ease: EASE.spring, clearProps: 'transform,opacity' }
      );
    },
    { dependencies: [value], scope: el }
  );

  return <span ref={el} className="tabular inline-block origin-left" />;
};

interface UsersTableProps extends UserActionHandlers {
  users: User[];
  currentUserId?: number;
  isSelfHosted: boolean;
  busyId: number | null;
  /** Ids being deleted: when one leaves `users`, its row collapses out instead of vanishing. */
  removingIds: readonly number[];
  /** Per-user delay (s) for the next status highlight, e.g. while an approval flight lands. */
  highlightDelays?: React.MutableRefObject<Map<number, number>>;
}

interface LeavingRow {
  user: User;
  /** Index in the previous list, where the row keeps its place while it collapses. */
  index: number;
}

/**
 * Users with status, role, license and limits. When a user's status changes (approve, ban,
 * unban) the row answers with a short accent bar and a pop of the new status badge. A
 * deleted user's row fades, then the rows below glide up into its place (transforms only,
 * inside the table) before it is removed.
 */
export const UsersTable: React.FC<UsersTableProps> = ({
  users,
  currentUserId,
  isSelfHosted,
  busyId,
  removingIds,
  highlightDelays,
  ...handlers
}) => {
  const root = useRef<HTMLDivElement>(null);
  const seen = useRef(new Map<number, string>());
  const collapsing = useRef(new Set<number>());
  const moved = useRef<HTMLElement[]>([]);

  // Keep deleted rows on screen for their exit (state derived from the previous props).
  const [prevUsers, setPrevUsers] = useState(users);
  const [leaving, setLeaving] = useState<LeavingRow[]>([]);
  if (users !== prevUsers) {
    const ids = new Set(users.map((u) => u.id));
    const gone = motion.reduced()
      ? []
      : prevUsers
          .map((user, index) => ({ user, index }))
          .filter(({ user }) => !ids.has(user.id) && removingIds.includes(user.id));
    setPrevUsers(users);
    if (gone.length) {
      setLeaving((l) => [...l.filter((r) => !gone.some((g) => g.user.id === r.user.id)), ...gone]);
    }
  }

  const rows: Array<{ user: User; leaving: boolean }> = users.map((user) => ({
    user,
    leaving: false,
  }));
  for (const r of [...leaving].sort((a, b) => a.index - b.index)) {
    if (!rows.some((x) => x.user.id === r.user.id)) {
      rows.splice(Math.min(r.index, rows.length), 0, { user: r.user, leaving: true });
    }
  }

  const { contextSafe } = useGSAP(
    () => {
      const table = root.current;
      if (!table) {
        return;
      }
      // Rows lifted by a finished collapse are now in their real place.
      const settled = moved.current.filter((el) => !el.hasAttribute('data-leaving'));
      if (settled.length && !collapsing.current.size) {
        gsap.set(settled, { clearProps: 'transform' });
        moved.current = [];
      }
      for (const { user } of leaving) {
        if (collapsing.current.has(user.id)) {
          continue;
        }
        const row = table.querySelector<HTMLElement>(`[data-leaving="${user.id}"]`);
        if (!row) {
          continue;
        }
        collapsing.current.add(user.id);
        const below: HTMLElement[] = [];
        for (let el = row.nextElementSibling; el; el = el.nextElementSibling) {
          below.push(el as HTMLElement);
        }
        moved.current.push(...below);
        const finish = contextSafe(() => {
          collapsing.current.delete(user.id);
          setLeaving((l) => l.filter((r) => r.user.id !== user.id));
        });
        gsap
          .timeline({ onComplete: finish })
          .to(row, { opacity: 0, duration: DUR.exit + 0.06, ease: EASE.in })
          .to(below, { y: -row.offsetHeight, duration: DUR.enter + 0.06, ease: EASE.inOut });
      }
    },
    { dependencies: [leaving], scope: root }
  );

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
        const delay = highlightDelays?.current.get(id) ?? 0;
        highlightDelays?.current.delete(id);
        const row = root.current.querySelector(`[data-user-row="${id}"]`);
        const bar = row?.querySelector('[data-flash]');
        const badge = row?.querySelector('[data-status]');
        if (bar) {
          gsap
            .timeline({ delay })
            .fromTo(
              bar,
              { opacity: 0, scaleY: 0.3 },
              { opacity: 1, scaleY: 1, duration: DUR.enter, ease: EASE.out }
            )
            .to(bar, { opacity: 0, duration: 0.5, ease: EASE.in }, '+=0.9');
        }
        if (badge) {
          gsap.fromTo(
            badge,
            { scale: 0.82 },
            { scale: 1, duration: 0.32, ease: EASE.spring, delay }
          );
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
            <TH className="w-10 pr-4">
              <span className="sr-only">Actions</span>
            </TH>
          </tr>
        </THead>
        <TBody>
          {rows.map(({ user: u, leaving: isLeaving }) => {
            const isSelf = u.id === currentUserId;
            return (
              <TR
                key={u.id}
                data-user-row={u.id}
                data-leaving={isLeaving ? u.id : undefined}
                aria-hidden={isLeaving || undefined}
                className={isLeaving ? 'pointer-events-none' : undefined}
              >
                <TD className="relative max-w-[16rem] pl-5 xl:max-w-[18rem]">
                  <span
                    data-flash
                    aria-hidden
                    className={cn(
                      'pointer-events-none absolute inset-y-2 left-0 w-[3px] rounded-full opacity-0',
                      barTone[statusTone(u.status)]
                    )}
                  />
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={u.name} email={u.email} size={32} className="shrink-0" />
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
                    disabled={busyId === u.id || isLeaving}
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
