import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { RiDeleteBinLine, RiRefreshLine, RiTeamLine, RiUserAddLine } from '@remixicon/react';
import { useAppDispatch, useAppSelector } from '@/store/store';
import {
  fetchAppMembers,
  removeAppMember,
  shareApp,
  updateAppMember,
} from '@/store/slices/appsSlice';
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
  Panel,
  PanelBody,
  PanelHeader,
  Select,
  SkeletonRows,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { gsap, useGSAP, DUR, motion } from '@/lib/gsap';
import { formatDate, getAppPermissions, rejectedMessage } from './AppDetailsShared';

interface MembersProps {
  appId: string;
}

type ShareRole = 'moderator' | 'viewer';

const ROLE_HELP: Record<ShareRole, string> = {
  moderator: 'Can edit the app and send notifications.',
  viewer: 'Can read keys, devices and history. Cannot change anything.',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const Members: React.FC<MembersProps> = ({ appId }) => {
  const dispatch = useAppDispatch();
  const members = useAppSelector((s) => s.apps.members);
  const app = useAppSelector((s) => s.apps.selectedApp);
  const user = useAppSelector((s) => s.auth.user);
  const root = useRef<HTMLDivElement>(null);

  const [fetching, setFetching] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [role, setRole] = useState<ShareRole>('viewer');
  const [sharing, setSharing] = useState(false);
  const [rowBusy, setRowBusy] = useState<number | null>(null);
  const [toRemove, setToRemove] = useState<AppMember | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [addedId, setAddedId] = useState<number | null>(null);

  const canManage = app ? getAppPermissions(app, user).canManageMembers : false;

  const load = useCallback(async () => {
    setFetching(true);
    setLoadError(null);
    const result = await dispatch(fetchAppMembers(appId));
    if (fetchAppMembers.rejected.match(result)) {
      setLoadError(rejectedMessage(result.payload, 'Could not load members. Try again.'));
    }
    setFetching(false);
  }, [appId, dispatch]);

  useEffect(() => {
    void load();
  }, [load]);

  // A newly shared member slides into the table so the result of "Share access" is visible.
  useGSAP(
    () => {
      if (addedId === null || motion.reduced()) {
        return;
      }
      const row = root.current?.querySelector(`[data-member="${addedId}"]`);
      if (row) {
        gsap.fromTo(row, { opacity: 0, y: -6 }, { opacity: 1, y: 0, duration: DUR.enter });
      }
    },
    { scope: root, dependencies: [addedId] }
  );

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
      const result = await dispatch(shareApp({ appId, email: value, role }));
      if (shareApp.fulfilled.match(result)) {
        toast.success(`Access shared with ${value}`);
        setAddedId(result.payload.id);
        setEmail('');
        setRole('viewer');
      } else {
        toast.error(rejectedMessage(result.payload, 'Could not share the app. Try again.'));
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
      const result = await dispatch(updateAppMember({ appId, userId: member.id, role: next }));
      if (updateAppMember.fulfilled.match(result)) {
        toast.success(`${member.name} is now a ${next}`);
      } else {
        toast.error(rejectedMessage(result.payload, 'Could not change the role. Try again.'));
      }
    } finally {
      setRowBusy(null);
    }
  };

  const onRemove = async () => {
    if (!toRemove) {
      return;
    }
    setRowBusy(toRemove.id);
    try {
      const result = await dispatch(removeAppMember({ appId, userId: toRemove.id }));
      if (removeAppMember.fulfilled.match(result)) {
        toast.success(`${toRemove.name} removed`);
        setRemoveOpen(false);
      } else {
        toast.error(rejectedMessage(result.payload, 'Could not remove the member. Try again.'));
      }
    } finally {
      setRowBusy(null);
    }
  };

  const sorted = [...members].sort((a, b) => {
    if (a.role === 'owner') {
      return -1;
    }
    if (b.role === 'owner') {
      return 1;
    }
    return a.name.localeCompare(b.name);
  });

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
            fetching && members.length === 0
              ? 'Loading members'
              : `${members.length} ${members.length === 1 ? 'person has' : 'people have'} access to this app.`
          }
          actions={
            <Button
              variant="ghost"
              size="sm"
              icon={<RiRefreshLine size={16} />}
              onClick={() => void load()}
              disabled={fetching}
            >
              Refresh
            </Button>
          }
        />

        {loadError && members.length === 0 ? (
          <PanelBody>
            <Callout
              tone="bad"
              title="Members could not be loaded"
              action={
                <Button variant="secondary" size="sm" onClick={() => void load()}>
                  Try again
                </Button>
              }
            >
              {loadError}
            </Callout>
          </PanelBody>
        ) : fetching && members.length === 0 ? (
          <SkeletonRows rows={3} />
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
                        <Avatar name={m.name} email={m.email} size={32} />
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
        onClose={() => rowBusy === null && setRemoveOpen(false)}
        onConfirm={onRemove}
        loading={toRemove !== null && rowBusy === toRemove.id}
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
