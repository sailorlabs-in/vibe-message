import React from 'react';
import type { User } from '@/store/api';
import { Avatar, Button, Panel, PanelHeader } from '@/components/ui';

const SHOWN = 5;

interface UsersPendingPanelProps {
  users: User[];
  busyId: number | null;
  /** `from` is the row element, so the screen can fly it into the table once approved. */
  onApprove: (user: User, from: HTMLElement | null) => void;
  onBan: (user: User) => void;
  onReviewAll: () => void;
}

/**
 * Sign-ups waiting for approval, pinned above the table so they are handled first. An
 * approved row lifts out of this panel and flies into its place in the table (see
 * `UsersFlight`).
 */
export const UsersPendingPanel: React.FC<UsersPendingPanelProps> = ({
  users,
  busyId,
  onApprove,
  onBan,
  onReviewAll,
}) => {
  if (users.length === 0) {
    return null;
  }
  const shown = users.slice(0, SHOWN);
  return (
    <Panel className="border-signal/50">
      <PanelHeader
        title={
          <span className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-signal" aria-hidden />
            {users.length === 1
              ? '1 account is waiting for approval'
              : `${users.length} accounts are waiting for approval`}
          </span>
        }
        description="They cannot use the dashboard until you approve them, and they need to sign in again afterwards."
        actions={
          users.length > SHOWN ? (
            <Button variant="secondary" size="sm" onClick={onReviewAll}>
              Review all {users.length}
            </Button>
          ) : undefined
        }
      />
      <ul className="divide-y divide-line">
        {shown.map((u) => (
          <li
            key={u.id}
            data-pending-row={u.id}
            className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={u.name} email={u.email} size={32} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{u.name}</p>
                <p className="truncate text-xs text-ink-muted">{u.email}</p>
              </div>
            </div>
            <div data-pending-actions className="flex shrink-0 gap-2">
              <Button variant="ghost" size="sm" onClick={() => onBan(u)} disabled={busyId === u.id}>
                Ban
              </Button>
              <Button
                size="sm"
                onClick={(e) => onApprove(u, e.currentTarget.closest('li'))}
                loading={busyId === u.id}
              >
                Approve
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
};
