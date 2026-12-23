import React, { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { RiRefreshLine, RiSearchLine, RiUserSearchLine } from '@remixicon/react';
import { useAuth } from '@/context/AuthContext';
import { useSystem } from '@/context/SystemContext';
import {
  getApiErrorCode,
  getApiErrorMessage,
  isCancelledError,
  useApproveEnterpriseKeyMutation,
  useDeleteUserMutation,
  useGetAdminUsersQuery,
  useRevokeEnterpriseKeyMutation,
  useSendWarningMutation,
  useUpdateUserAppLimitMutation,
  useUpdateUserCronJobLimitMutation,
  useUpdateUserRetentionPermissionMutation,
  useUpdateUserRoleMutation,
  useUpdateUserStatusMutation,
  type User,
  type UserRole,
  type UserStatus,
} from '@/store/api';
import {
  Button,
  Callout,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  PageHeader,
  Panel,
  Segmented,
  Tabs,
} from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { DeviceWipePanel } from '@/components/system/DeviceWipePanel';
import { useApprovalFlight } from './UsersFlight';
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

/** The user was deleted elsewhere (another super admin, another tab). */
const GONE_CODES = new Set(['user.not-found', 'common.not-found']);

export const Users: React.FC = () => {
  const navigate = useNavigate();
  const { user: me } = useAuth();
  const { isSelfHosted } = useSystem();
  const [params, setParams] = useSearchParams();

  // Every user, filtered client side (counts per status need the whole list).
  const { data: users, error, isError, isLoading, isFetching, refetch } = useGetAdminUsersQuery();
  const [updateStatus] = useUpdateUserStatusMutation();
  const [updateRole] = useUpdateUserRoleMutation();
  const [updateAppLimit] = useUpdateUserAppLimitMutation();
  const [updateCronJobLimit] = useUpdateUserCronJobLimitMutation();
  const [updateRetention] = useUpdateUserRetentionPermissionMutation();
  const [sendWarning] = useSendWarningMutation();
  const [removeUser] = useDeleteUserMutation();
  const [approveKey] = useApproveEnterpriseKeyMutation();
  const [revokeKey] = useRevokeEnterpriseKeyMutation();

  const [query, setQuery] = useState('');
  const [role, setRole] = useState<RoleFilter>('all');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [removingIds, setRemovingIds] = useState<number[]>([]);

  const [limit, setLimit] = useState<{ user: User; kind: LimitKind } | null>(null);
  const [warnUser, setWarnUser] = useState<User | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [deleteTyped, setDeleteTyped] = useState('');
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [working, setWorking] = useState(false);

  const tableRoot = useRef<HTMLDivElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const highlightDelays = useRef(new Map<number, number>());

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

  const flight = useApprovalFlight(list, tableRoot, highlightDelays);

  // Filter, search and status-tab changes crossfade the results instead of jumping.
  const filterKey = `${tab}|${role}|${query.trim().toLowerCase()}`;
  const lastFilterKey = useRef(filterKey);
  useGSAP(
    () => {
      if (lastFilterKey.current === filterKey) {
        return;
      }
      lastFilterKey.current = filterKey;
      if (!results.current || motion.reduced()) {
        return;
      }
      gsap.fromTo(
        results.current,
        { opacity: 0.25, y: 6 },
        {
          opacity: 1,
          y: 0,
          duration: DUR.enter,
          ease: EASE.out,
          overwrite: 'auto',
          clearProps: 'transform,opacity',
        }
      );
    },
    { dependencies: [filterKey], scope: results }
  );

  // ── Actions ─────────────────────────────────────────────────────────────────

  /** Toasts a failed action; a user deleted elsewhere also refreshes the list. */
  const reportError = (err: unknown, failure: string) => {
    if (isCancelledError(err)) {
      return;
    }
    const code = getApiErrorCode(err);
    if (code && GONE_CODES.has(code)) {
      toast.error('This user no longer exists. The list has been refreshed.');
      void refetch();
      return;
    }
    toast.error(getApiErrorMessage(err, failure));
  };

  /** Runs a row action with the row marked busy. Returns true on success. */
  const act = async (
    u: User,
    run: () => Promise<unknown>,
    success: string,
    failure: string
  ): Promise<boolean> => {
    setBusyId(u.id);
    try {
      await run();
      toast.success(success);
      return true;
    } catch (err) {
      reportError(err, failure);
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const setStatus = (u: User, status: UserStatus, success: string, failure: string) =>
    act(u, () => updateStatus({ userId: u.id, status }).unwrap(), success, failure);

  const approve = (u: User) =>
    setStatus(u, 'APPROVED', `${u.name} approved. ${RELOGIN}`, 'Could not approve this user.');

  /** Approve from the pending panel: the row flies into the table once it is approved. */
  const approveFromPanel = async (u: User, from: HTMLElement | null) => {
    flight.prepare(u, from);
    const ok = await approve(u);
    if (!ok) {
      flight.cancel(u.id);
    }
  };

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
          () => updateRole({ userId: u.id, role: next }).unwrap(),
          promote
            ? `${u.name} is now a super admin. ${RELOGIN}`
            : `${u.name} is no longer a super admin. ${RELOGIN}`,
          'Could not change the role.'
        ),
    });
  };

  // Optimistic in the cache (the menu label flips at once), rolled back on error.
  const toggleRetention = (u: User) => {
    const grant = !u.can_manage_retention;
    return act(
      u,
      () => updateRetention({ userId: u.id, canManageRetention: grant }).unwrap(),
      grant
        ? `${u.name} can now set retention on their apps`
        : `${u.name} can no longer set retention on their apps`,
      'Could not update the retention permission.'
    );
  };

  const issueLicense = (u: User) =>
    act(
      u,
      () => approveKey(u.id).unwrap(),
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
          () => revokeKey(u.id).unwrap(),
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
      () =>
        kind === 'app'
          ? updateAppLimit({ userId: u.id, appLimit: value }).unwrap()
          : updateCronJobLimit({ userId: u.id, cronJobLimit: value }).unwrap(),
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
      () => sendWarning({ userId: u.id, message }).unwrap(),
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
    // Marks the row so it collapses out when the cache drops it.
    setRemovingIds((ids) => [...ids, u.id]);
    try {
      const { deletedAppsCount: n } = await removeUser(u.id).unwrap();
      toast.success(`${u.name} deleted, with ${n} ${n === 1 ? 'app' : 'apps'}`);
      closeDelete();
    } catch (err) {
      setRemovingIds((ids) => ids.filter((id) => id !== u.id));
      reportError(err, 'Could not delete this user.');
    } finally {
      setBusyId(null);
      setWorking(false);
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

  const filtered = query.trim() !== '' || role !== 'all';
  // Background refetch (after a status change, or Refresh) while rows are on screen.
  const refreshing = isFetching && !isLoading;

  return (
    <>
      <PageHeader
        title="Users"
        description="Approve sign-ups, set limits and manage access across the installation."
        actions={
          <Button
            variant="secondary"
            icon={<RiRefreshLine size={16} />}
            onClick={() => void refetch()}
            loading={refreshing}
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
            onApprove={(u, from) => void approveFromPanel(u, from)}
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

          {isError && !users ? (
            <div className="p-5">
              <Callout
                tone="bad"
                title="Users did not load"
                action={
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void refetch()}
                    loading={isFetching}
                  >
                    Retry
                  </Button>
                }
              >
                {getApiErrorMessage(error, 'Could not load the users. Try again.')}
              </Callout>
            </div>
          ) : isLoading || !users ? (
            <LoadingBlock size="sm" label="Loading users" className="min-h-[20rem]" />
          ) : (
            <div ref={results} aria-busy={refreshing || undefined}>
              {isError && (
                <div className="border-b border-line px-5 py-3">
                  <Callout
                    tone="bad"
                    title="Could not refresh the users"
                    action={
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void refetch()}
                        loading={isFetching}
                      >
                        Retry
                      </Button>
                    }
                  >
                    {getApiErrorMessage(error, 'Showing the last loaded list.')}
                  </Callout>
                </div>
              )}
              {visible.length === 0 ? (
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
                <div ref={tableRoot}>
                  <UsersTable
                    users={visible}
                    currentUserId={me?.id}
                    isSelfHosted={isSelfHosted}
                    busyId={busyId}
                    removingIds={removingIds}
                    highlightDelays={highlightDelays}
                    {...handlers}
                  />
                </div>
              )}
            </div>
          )}
        </Panel>

        <DeviceWipePanel />
      </div>

      {flight.flightLayer}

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
