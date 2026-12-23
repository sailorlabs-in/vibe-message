import React, { useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { RiDeleteBinLine, RiRefreshLine, RiTeamLine, RiUserAddLine } from '@remixicon/react';
import { useAppSelector } from '@/store/store';
import {
  getApiErrorCode,
  getApiErrorMessage,
  useGetAppMembersQuery,
  useGetAppQuery,
  useRemoveMemberMutation,
  useShareAppMutation,
  useUpdateMemberRoleMutation,
  type ShareRole,
} from '@/store/api';
import type { AppMember } from '@/types';
import {
  Avatar,
  Badge,
  Button,
  Callout,
  ConfirmDialog,
  EmptyState,
  Field,
  IconButton,
  Input,
  LoadingBlock,
  Panel,
  PanelBody,
  PanelHeader,
  Select,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { gsap, useGSAP, DUR, motion } from '@/lib/gsap';
import { formatDate, getAppPermissions, isAppAccessError } from './AppDetailsShared';

interface MembersProps {
  appId: string;
}

const ROLE_HELP: Record<ShareRole, string> = {
  moderator: 'Can edit the app and send notifications.',
  viewer: 'Can read keys, devices and history. Cannot change anything.',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Owner first, then everyone else by name. */
function sortMembers(members: AppMember[]): AppMember[] {
  return [...members].sort((a, b) => {
    if (a.role === 'owner') {
      return -1;
    }
    if (b.role === 'owner') {
      return 1;
    }
    return a.name.localeCompare(b.name);
  });
}

export const Members: React.FC<MembersProps> = ({ appId }) => {
  const user = useAppSelector((s) => s.auth.user);
  const { currentData: app, refetch: refetchApp } = useGetAppQuery(appId);
  const {
    currentData: members,
    error,
    isError,
    isFetching,
    refetch,
  } = useGetAppMembersQuery(appId);
  const [shareApp] = useShareAppMutation();
  const [updateMemberRole] = useUpdateMemberRoleMutation();
  const [removeMember] = useRemoveMemberMutation();

  const root = useRef<HTMLDivElement>(null);
  /** Member roles from the previous render, to spot invites and role changes. */
  const seen = useRef<Map<number, AppMember['role']> | null>(null);
  /** Set while a removed row collapses: the rows below it close the gap from this offset. */
  const collapse = useRef<{ below: number[]; height: number } | null>(null);

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [role, setRole] = useState<ShareRole>('viewer');
  const [sharing, setSharing] = useState(false);
  const [rowBusy, setRowBusy] = useState<number | null>(null);
  const [toRemove, setToRemove] = useState<AppMember | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);

  const canManage = app ? getAppPermissions(app, user).canManageMembers : false;
  const sorted = useMemo(() => (members ? sortMembers(members) : []), [members]);
  const count = members?.length ?? 0;

  // Answer every change to the list: an invited member slides in, a changed role pops,
  // and after a removal the rows below close the gap.
  useGSAP(
    () => {
      if (!members) {
        return;
      }
      const prev = seen.current;
      seen.current = new Map(members.map((m) => [m.id, m.role]));
      const gap = collapse.current;
      collapse.current = null;
      if (!prev || motion.reduced() || !root.current) {
        return;
      }
      const q = (sel: string) => root.current?.querySelector<HTMLElement>(sel) ?? null;

      for (const m of members) {
        const before = prev.get(m.id);
        if (before === undefined) {
          const row = q(`[data-member="${m.id}"]`);
          if (row) {
            gsap
              .timeline()
              .fromTo(
                row,
                { opacity: 0, y: -10 },
                { opacity: 1, y: 0, duration: DUR.enter + 0.1, clearProps: 'transform,opacity' }
              )
              .fromTo(
                row.querySelector('[data-avatar]'),
                { scale: 0.5 },
                { scale: 1, duration: DUR.story, ease: 'back.out(2.4)', clearProps: 'transform' },
                '<0.05'
              );
          }
        } else if (before !== m.role) {
          const badge = q(`[data-role="${m.id}"]`);
          if (badge) {
            gsap.fromTo(
              badge,
              { scale: 0.86 },
              { scale: 1, duration: DUR.story, ease: 'back.out(3)', clearProps: 'transform' }
            );
          }
        }
      }

      if (gap) {
        const rows = gap.below
          .map((id) => q(`[data-member="${id}"]`))
          .filter((r): r is HTMLElement => r !== null);
        if (rows.length) {
          gsap.fromTo(
            rows,
            { y: gap.height },
            { y: 0, duration: DUR.enter + 0.08, ease: 'power3.out', clearProps: 'transform' }
          );
        }
      }
    },
    { scope: root, dependencies: [members] }
  );

  const { contextSafe } = useGSAP({ scope: root });

  /** Fades the row out; resolves when it is gone (at once with reduced motion). */
  const exitRow = contextSafe((member: AppMember): Promise<void> => {
    const row = root.current?.querySelector<HTMLElement>(`[data-member="${member.id}"]`);
    if (!row) {
      return Promise.resolve();
    }
    const index = sorted.findIndex((m) => m.id === member.id);
    collapse.current = {
      below: sorted.slice(index + 1).map((m) => m.id),
      height: row.getBoundingClientRect().height,
    };
    if (motion.reduced()) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      gsap.to(row, {
        opacity: 0,
        scale: 0.97,
        // Let the confirm dialog leave first so the collapse is visible.
        delay: DUR.exit,
        duration: DUR.exit + 0.06,
        ease: 'power2.in',
        onComplete: () => resolve(),
      });
    });
  });

  /** Puts a row back if a removal fails before the cache rolls back. */
  const restoreRow = contextSafe((member: AppMember) => {
    collapse.current = null;
    const row = root.current?.querySelector<HTMLElement>(`[data-member="${member.id}"]`);
    if (row) {
      gsap.to(row, { opacity: 1, scale: 1, duration: DUR.enter, clearProps: 'transform,opacity' });
    }
  });

  const onAccessLost = (err: unknown) => {
    if (isAppAccessError(err)) {
      // Only the owner manages members: reload the role so the controls disappear.
      void refetchApp();
    }
  };

  const onShare = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = email.trim();
    if (!EMAIL_RE.test(value)) {
      setEmailError('Enter the email address of a registered user.');
      return;
    }
    setEmailError(null);
    setSharing(true);
    try {
      // Invalidates the member list; the refetched row slides in.
      await shareApp({ appId, email: value, role }).unwrap();
      toast.success(`Access shared with ${value}`);
      setEmail('');
      setRole('viewer');
    } catch (err) {
      const code = getApiErrorCode(err);
      if (
        code === 'user.not-found' ||
        code === 'app.member-already-exists' ||
        code === 'app.member-already-owner'
      ) {
        // Problems with the address itself belong next to the field.
        setEmailError(getApiErrorMessage(err, 'Could not share the app with this address.'));
      } else {
        toast.error(getApiErrorMessage(err, 'Could not share the app. Try again.'));
        onAccessLost(err);
      }
    } finally {
      setSharing(false);
    }
  };

  const onRoleChange = async (member: AppMember, next: ShareRole) => {
    if (next === member.role) {
      return;
    }
    setRowBusy(member.id);
    try {
      // Optimistic: the role changes in the cache at once and rolls back on error.
      await updateMemberRole({ appId, userId: member.id, role: next }).unwrap();
      toast.success(`${member.name} is now a ${next}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not change the role. Try again.'));
      onAccessLost(err);
    } finally {
      setRowBusy(null);
    }
  };

  const onRemove = async () => {
    if (!toRemove) {
      return;
    }
    const member = toRemove;
    setRowBusy(member.id);
    setRemoveOpen(false);
    try {
      await exitRow(member);
      // Optimistic: the row leaves the cache at once and comes back on error.
      await removeMember({ appId, userId: member.id }).unwrap();
      toast.success(`${member.name} removed`);
    } catch (err) {
      restoreRow(member);
      if (getApiErrorCode(err) === 'app.member-not-found') {
        // Already gone (removed elsewhere): just resync the list.
        void refetch();
        return;
      }
      toast.error(getApiErrorMessage(err, 'Could not remove the member. Try again.'));
      onAccessLost(err);
    } finally {
      setRowBusy(null);
    }
  };

  return (
    <div ref={root} className="space-y-6">
      {canManage ? (
        <Panel>
          <PanelHeader
            title="Share access"
            description="Invite someone who already has a Vibe Message account. They get an email."
          />
          <PanelBody>
            <form
              onSubmit={onShare}
              noValidate
              className="grid gap-4 md:grid-cols-[minmax(0,1fr)_14rem_auto] md:items-start"
            >
              <Field label="Email" error={emailError}>
                {(p) => (
                  <Input
                    {...p}
                    type="email"
                    autoComplete="off"
                    placeholder="teammate@example.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (emailError) {
                        setEmailError(null);
                      }
                    }}
                    disabled={sharing}
                  />
                )}
              </Field>
              <Field label="Role" hint={ROLE_HELP[role]}>
                {(p) => (
                  <Select
                    {...p}
                    value={role}
                    onChange={(e) => setRole(e.target.value as ShareRole)}
                    disabled={sharing}
                  >
                    <option value="viewer">Viewer</option>
                    <option value="moderator">Moderator</option>
                  </Select>
                )}
              </Field>
              <Button
                type="submit"
                icon={<RiUserAddLine size={16} />}
                loading={sharing}
                className="md:mt-[1.625rem]"
              >
                Share access
              </Button>
            </form>
          </PanelBody>
        </Panel>
      ) : (
        <Callout>Only the owner can invite members, change roles or remove access.</Callout>
      )}

      <Panel>
        <PanelHeader
          title="Members"
          description={
            !members
              ? 'Loading members'
              : `${count} ${count === 1 ? 'person has' : 'people have'} access to this app.`
          }
          actions={
            <Button
              variant="ghost"
              size="sm"
              icon={<RiRefreshLine size={16} />}
              onClick={() => void refetch()}
              loading={isFetching && !!members}
              disabled={isFetching}
            >
              Refresh
            </Button>
          }
        />

        {isError && !isFetching && members && (
          <PanelBody className="border-b border-line">
            <Callout tone="signal" title="Showing the last list that loaded">
              {getApiErrorMessage(error, 'Could not refresh members.')}
            </Callout>
          </PanelBody>
        )}

        {!members ? (
          isError && !isFetching ? (
            <PanelBody>
              <Callout
                tone="bad"
                title="Members could not be loaded"
                action={
                  <Button variant="secondary" size="sm" onClick={() => void refetch()}>
                    Try again
                  </Button>
                }
              >
                {getApiErrorMessage(error, 'Could not load members. Try again.')}
              </Callout>
            </PanelBody>
          ) : (
            <LoadingBlock size="sm" label="Loading members" className="min-h-[16rem]" />
          )
        ) : sorted.length === 0 ? (
          <EmptyState
            icon={<RiTeamLine size={22} />}
            title="No members yet"
            description={
              canManage
                ? 'Share access above to let a teammate work on this app.'
                : 'Only the owner can add members.'
            }
          />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Member</TH>
                <TH>Role</TH>
                <TH className="hidden md:table-cell">Added</TH>
                {canManage && (
                  <TH className="text-right">
                    <span className="sr-only">Actions</span>
                  </TH>
                )}
              </TR>
            </THead>
            <TBody>
              {sorted.map((m) => {
                const isOwner = m.role === 'owner';
                const isMe = !!user && user.email === m.email;
                return (
                  <TR key={m.id} data-member={m.id}>
                    <TD>
                      <div className="flex min-w-0 items-center gap-3">
                        <span data-avatar className="inline-flex shrink-0">
                          <Avatar name={m.name} email={m.email} size={32} />
                        </span>
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 truncate font-semibold text-ink">
                            <span className="truncate">{m.name}</span>
                            {isMe && <Badge>You</Badge>}
                          </p>
                          <p className="truncate text-xs text-ink-muted">{m.email}</p>
                        </div>
                      </div>
                    </TD>
                    <TD>
                      <span data-role={m.id} className="inline-flex origin-left">
                        {isOwner ? (
                          <Badge tone="primary">Owner</Badge>
                        ) : canManage ? (
                          <Select
                            aria-label={`Role for ${m.name}`}
                            value={m.role}
                            onChange={(e) => void onRoleChange(m, e.target.value as ShareRole)}
                            disabled={rowBusy === m.id}
                            className="h-8 w-36 text-xs"
                          >
                            <option value="viewer">Viewer</option>
                            <option value="moderator">Moderator</option>
                          </Select>
                        ) : (
                          <Badge>{m.role === 'moderator' ? 'Moderator' : 'Viewer'}</Badge>
                        )}
                      </span>
                    </TD>
                    <TD className="hidden whitespace-nowrap text-ink-soft md:table-cell">
                      <span className="tabular">{formatDate(m.joined_at)}</span>
                    </TD>
                    {canManage && (
                      <TD className="text-right">
                        {!isOwner && (
                          <IconButton
                            label={`Remove ${m.name}`}
                            size="sm"
                            tone="danger"
                            disabled={rowBusy === m.id}
                            onClick={() => {
                              setToRemove(m);
                              setRemoveOpen(true);
                            }}
                          >
                            <RiDeleteBinLine size={16} />
                          </IconButton>
                        )}
                      </TD>
                    )}
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </Panel>

      <ConfirmDialog
        open={removeOpen}
        onClose={() => setRemoveOpen(false)}
        onConfirm={onRemove}
        title="Remove this member?"
        description={
          <>
            <span className="font-semibold text-ink">{toRemove?.name ?? 'This member'}</span>
            {toRemove?.email ? ` (${toRemove.email})` : ''} loses access to this app right away. You
            can share it with them again later.
          </>
        }
        confirmLabel="Remove access"
      />
    </div>
  );
};
