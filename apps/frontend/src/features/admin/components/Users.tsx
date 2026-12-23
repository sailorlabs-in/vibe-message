import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { RiRefreshLine, RiSearchLine, RiUserSearchLine } from '@remixicon/react';
import { useAuth } from '@/context/AuthContext';
import { useSystem } from '@/context/SystemContext';
import { useAppDispatch, useAppSelector } from '@/store/store';
import {
  approveEnterpriseKey,
  fetchAllUsers,
  removeUser,
  revokeEnterpriseKey,
  sendWarning,
  updateAppLimit,
  updateCronJobLimit,
  updateRole,
  updateStatus,
  updateUserRetentionPermission,
} from '@/store/slices/adminSlice';
import type { User, UserRole, UserStatus } from '@/types';
import {
  Button,
  Callout,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Panel,
  Segmented,
  SkeletonRows,
  Tabs,
} from '@/components/ui';
import { DeviceWipePanel } from '@/components/system/DeviceWipePanel';
import { UsersLimitModal, type LimitKind } from './UsersLimitModal';
import { UsersPendingPanel } from './UsersPendingPanel';
import { UsersTable } from './UsersTable';
import { UsersWarningModal } from './UsersWarningModal';

type StatusTab = 'all' | 'pending' | 'approved' | 'banned';
type RoleFilter = 'all' | 'SUPER_ADMIN' | 'ADMIN';

const TAB_STATUS: Record<Exclude<StatusTab, 'all'>, UserStatus> = {
  pending: 'PENDING',
  approved: 'APPROVED',
  banned: 'BANNED',
};

interface ConfirmState {
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  variant: 'danger' | 'primary';
  run: () => Promise<boolean>;
}

const RELOGIN = 'It takes effect the next time they sign in.';

export const Users: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { user: me } = useAuth();
  const { isSelfHosted } = useSystem();
  const { users, loading, error } = useAppSelector((s) => s.admin);
  const [params, setParams] = useSearchParams();

  const [query, setQuery] = useState('');
  const [role, setRole] = useState<RoleFilter>('all');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);

  const [limit, setLimit] = useState<{ user: User; kind: LimitKind } | null>(null);
  const [warnUser, setWarnUser] = useState<User | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [deleteTyped, setDeleteTyped] = useState('');
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [working, setWorking] = useState(false);

  const rawTab = params.get('status') as StatusTab | null;
  const tab: StatusTab = rawTab && rawTab in TAB_STATUS ? rawTab : 'all';
  const setTab = (next: StatusTab) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (next === 'all') {
          p.delete('status');
        } else {
          p.set('status', next);
        }
        return p;
      },
      { replace: true }
    );

  const load = useCallback(async () => {
    await dispatch(fetchAllUsers(undefined));
    setLoaded(true);
  }, [dispatch]);

  useEffect(() => {
    void load();
  }, [load]);

  const list = useMemo(() => users ?? [], [users]);
  const counts = useMemo(
    () => ({
      all: list.length,
      pending: list.filter((u) => u.status === 'PENDING').length,
      approved: list.filter((u) => u.status === 'APPROVED').length,
      banned: list.filter((u) => u.status === 'BANNED').length,
    }),
    [list]
  );
  const pending = useMemo(() => list.filter((u) => u.status === 'PENDING'), [list]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list
      .filter((u) => tab === 'all' || u.status === TAB_STATUS[tab])
      .filter((u) => role === 'all' || u.role === role)
      .filter((u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  }, [list, tab, role, query]);

  // ── Actions ─────────────────────────────────────────────────────────────────

  /** Runs a row action with the row marked busy. Returns true on success. */
  const act = async (
    u: User,
    fn: () => Promise<{ ok: boolean; message?: string }>,
    success: string,
    failure: string
  ) => {
    setBusyId(u.id);
    const { ok, message } = await fn();
    setBusyId(null);
    if (ok) {
      toast.success(success);
    } else {
      toast.error(message ?? failure);
    }
    return ok;
  };

  const setStatus = (u: User, status: UserStatus, success: string, failure: string) =>
    act(
      u,
      async () => {
        const r = await dispatch(updateStatus({ userId: u.id, status }));
        return { ok: updateStatus.fulfilled.match(r), message: r.payload as string | undefined };
      },
      success,
      failure
    );

  const approve = (u: User) =>
    setStatus(u, 'APPROVED', `${u.name} approved. ${RELOGIN}`, 'Could not approve this user.');

  const unban = (u: User) =>
    setStatus(u, 'APPROVED', `${u.name} unbanned. ${RELOGIN}`, 'Could not unban this user.');

  const ban = (u: User) =>
    setConfirm({
      title: `Ban ${u.name}?`,
      description:
        'They cannot sign in again. A session they already have keeps working until it expires (up to 7 days), because access is read from their sign-in token. You can unban them later.',
      confirmLabel: 'Ban user',
      variant: 'danger',
      run: () => setStatus(u, 'BANNED', `${u.name} banned`, 'Could not ban this user.'),
    });

  const changeRole = (u: User, next: UserRole) => {
    const promote = next === 'SUPER_ADMIN';
    setConfirm({
      title: promote ? `Make ${u.name} a super admin?` : `Remove super admin from ${u.name}?`,
      description: promote
        ? `They can approve and ban users, change limits, wipe devices and edit system settings. ${RELOGIN}`
        : `They keep their own apps but lose access to the admin console. ${RELOGIN}`,
      confirmLabel: promote ? 'Make super admin' : 'Remove super admin',
      variant: promote ? 'primary' : 'danger',
      run: () =>
        act(
          u,
          async () => {
            const r = await dispatch(updateRole({ userId: u.id, role: next }));
            return { ok: updateRole.fulfilled.match(r), message: r.payload as string | undefined };
          },
          promote
            ? `${u.name} is now a super admin. ${RELOGIN}`
            : `${u.name} is no longer a super admin. ${RELOGIN}`,
          'Could not change the role.'
        ),
    });
  };

  const toggleRetention = (u: User) => {
    const grant = !u.can_manage_retention;
    return act(
      u,
      async () => {
        const r = await dispatch(
          updateUserRetentionPermission({ userId: u.id, canManageRetention: grant })
        );
        return {
          ok: updateUserRetentionPermission.fulfilled.match(r),
          message: r.payload as string | undefined,
        };
      },
      grant
        ? `${u.name} can now set retention on their apps`
        : `${u.name} can no longer set retention on their apps`,
      'Could not update the retention permission.'
    );
  };

  const issueLicense = (u: User) =>
    act(
      u,
      async () => {
        const r = await dispatch(approveEnterpriseKey(u.id));
        return {
          ok: approveEnterpriseKey.fulfilled.match(r),
          message: r.payload as string | undefined,
        };
      },
      `Enterprise license issued for ${u.name}`,
      'Could not issue the enterprise license.'
    );

  const revokeLicense = (u: User) =>
    setConfirm({
      title: `Revoke ${u.name}'s license?`,
      description:
        'Their self-hosted gateways fail the license check and stop at the next restart. They can request a new key from their account settings.',
      confirmLabel: 'Revoke license',
      variant: 'danger',
      run: () =>
        act(
          u,
          async () => {
            const r = await dispatch(revokeEnterpriseKey(u.id));
            return {
              ok: revokeEnterpriseKey.fulfilled.match(r),
              message: r.payload as string | undefined,
            };
          },
          `Enterprise license revoked for ${u.name}`,
          'Could not revoke the enterprise license.'
        ),
    });

  const runConfirm = async () => {
    if (!confirm) {
      return;
    }
    setWorking(true);
    const ok = await confirm.run();
    setWorking(false);
    if (ok) {
      setConfirm(null);
    }
  };

  const saveLimit = async (value: number | null) => {
    if (!limit) {
      return;
    }
    const { user: u, kind } = limit;
    setWorking(true);
    const ok = await act(
      u,
      async () => {
        if (kind === 'app') {
          const r = await dispatch(updateAppLimit({ userId: u.id, appLimit: value }));
          return {
            ok: updateAppLimit.fulfilled.match(r),
            message: r.payload as string | undefined,
          };
        }
        const r = await dispatch(updateCronJobLimit({ userId: u.id, cronJobLimit: value }));
        return {
          ok: updateCronJobLimit.fulfilled.match(r),
          message: r.payload as string | undefined,
        };
      },
      kind === 'app' ? 'App limit updated' : 'Cron job limit updated',
      kind === 'app' ? 'Could not update the app limit.' : 'Could not update the cron job limit.'
    );
    setWorking(false);
    if (ok) {
      setLimit(null);
    }
  };

  const sendWarningTo = async (message: string) => {
    if (!warnUser) {
      return;
    }
    const u = warnUser;
    setWorking(true);
    const ok = await act(
      u,
      async () => {
        const r = await dispatch(sendWarning({ userId: u.id, message }));
        return { ok: sendWarning.fulfilled.match(r), message: r.payload as string | undefined };
      },
      `Warning sent to ${u.name}`,
      'Could not send the warning.'
    );
    setWorking(false);
    if (ok) {
      setWarnUser(null);
    }
  };

  const deleteUser = async () => {
    if (!deleteTarget) {
      return;
    }
    const u = deleteTarget;
    setWorking(true);
    setBusyId(u.id);
    const r = await dispatch(removeUser(u.id));
    setBusyId(null);
    setWorking(false);
    if (removeUser.fulfilled.match(r)) {
      const n = r.payload.deletedAppsCount;
      toast.success(`${u.name} deleted, with ${n} ${n === 1 ? 'app' : 'apps'}`);
      closeDelete();
    } else {
      toast.error((r.payload as string | undefined) ?? 'Could not delete this user.');
    }
  };

  const closeDelete = () => {
    setDeleteTarget(null);
    setDeleteTyped('');
  };

  const handlers = {
    onViewApps: (u: User) => navigate(`/apps?userId=${u.id}`),
    onApprove: approve,
    onBan: ban,
    onUnban: unban,
    onSetAppLimit: (u: User) => setLimit({ user: u, kind: 'app' }),
    onSetCronJobLimit: (u: User) => setLimit({ user: u, kind: 'cron' }),
    onSendWarning: (u: User) => setWarnUser(u),
    onToggleRetention: toggleRetention,
    onChangeRole: changeRole,
    onIssueLicense: issueLicense,
    onRevokeLicense: revokeLicense,
    onDelete: (u: User) => setDeleteTarget(u),
  };

  const initialLoading = !loaded || (loading && list.length === 0);
  const filtered = query.trim() !== '' || role !== 'all';

  return (
    <>
      <PageHeader
        title="Users"
        description="Approve sign-ups, set limits and manage access across the installation."
        actions={
          <Button
            variant="secondary"
            icon={<RiRefreshLine size={16} />}
            onClick={() => void load()}
            loading={loading && loaded && busyId === null && !working}
          >
            Refresh
          </Button>
        }
      />

      <div className="space-y-6">
        {tab !== 'pending' && (
          <UsersPendingPanel
            users={pending}
            busyId={busyId}
            onApprove={approve}
            onBan={ban}
            onReviewAll={() => setTab('pending')}
          />
        )}

        <Panel>
          <Tabs
            label="Filter users by status"
            className="px-3"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'all', label: 'All', count: counts.all },
              { id: 'pending', label: 'Pending', count: counts.pending },
              { id: 'approved', label: 'Approved', count: counts.approved },
              { id: 'banned', label: 'Banned', count: counts.banned },
            ]}
          />
          <div className="flex flex-col gap-3 border-b border-line px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <Field label={<span className="sr-only">Search users</span>} className="sm:w-80">
              {(p) => (
                <div className="relative">
                  <RiSearchLine
                    size={16}
                    aria-hidden
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
                  />
                  <Input
                    {...p}
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search by name or email"
                    className="pl-9"
                  />
                </div>
              )}
            </Field>
            <Segmented
              label="Filter by role"
              size="sm"
              value={role}
              onChange={setRole}
              options={[
                { value: 'all', label: 'All roles' },
                { value: 'SUPER_ADMIN', label: 'Super admins' },
                { value: 'ADMIN', label: 'Admins' },
              ]}
            />
          </div>

          {error && list.length === 0 && !loading ? (
            <div className="p-5">
              <Callout
                tone="bad"
                title="Users did not load"
                action={
                  <Button size="sm" variant="secondary" onClick={() => void load()}>
                    Try again
                  </Button>
                }
              >
                {error}
              </Callout>
            </div>
          ) : initialLoading ? (
            <SkeletonRows rows={6} />
          ) : visible.length === 0 ? (
            <EmptyState
              icon={<RiUserSearchLine size={20} />}
              title={filtered ? 'No users match' : 'No users here'}
              description={
                filtered
                  ? 'Try another name or email, or clear the role filter.'
                  : tab === 'pending'
                    ? 'Nobody is waiting for approval.'
                    : tab === 'banned'
                      ? 'No one is banned.'
                      : 'Users appear here once they sign up.'
              }
              action={
                filtered ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setQuery('');
                      setRole('all');
                    }}
                  >
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <UsersTable
              users={visible}
              currentUserId={me?.id}
              isSelfHosted={isSelfHosted}
              busyId={busyId}
              {...handlers}
            />
          )}
        </Panel>

        <DeviceWipePanel />
      </div>

      <UsersLimitModal
        open={!!limit}
        user={limit?.user ?? null}
        kind={limit?.kind ?? 'app'}
        saving={working}
        onClose={() => !working && setLimit(null)}
        onSave={saveLimit}
      />

      <UsersWarningModal
        open={!!warnUser}
        user={warnUser}
        sending={working}
        onClose={() => !working && setWarnUser(null)}
        onSend={sendWarningTo}
      />

      <ConfirmDialog
        open={!!confirm}
        onClose={() => !working && setConfirm(null)}
        onConfirm={runConfirm}
        loading={working}
        title={confirm?.title ?? ''}
        description={confirm?.description}
        confirmLabel={confirm?.confirmLabel ?? 'Continue'}
        variant={confirm?.variant}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => !working && closeDelete()}
        onConfirm={deleteUser}
        loading={working}
        title={deleteTarget ? `Delete ${deleteTarget.name}?` : 'Delete user?'}
        description="Their account and every app they own are deleted, with devices, notifications and keys. This cannot be undone."
        confirmLabel="Delete user"
        confirmDisabled={
          !deleteTarget || deleteTyped.trim().toLowerCase() !== deleteTarget.email.toLowerCase()
        }
      >
        <Field
          label={
            <>
              Type <strong>{deleteTarget?.email}</strong> to confirm
            </>
          }
        >
          {(p) => (
            <Input
              {...p}
              value={deleteTyped}
              onChange={(e) => setDeleteTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          )}
        </Field>
      </ConfirmDialog>
    </>
  );
};
