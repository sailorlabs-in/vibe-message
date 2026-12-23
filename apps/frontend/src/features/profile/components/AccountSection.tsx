import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '@/context/AuthContext';
import { useSystem } from '@/context/SystemContext';
import {
  getApiErrorCode,
  getApiErrorMessage,
  isCancelledError,
  useGetMeQuery,
  useUpdateProfileMutation,
} from '@/store/api';
import {
  Badge,
  Button,
  DescriptionList,
  Field,
  Input,
  Panel,
  PanelBody,
  PanelHeader,
  Spinner,
  StatusBadge,
} from '@/components/ui';
import { PROFILE_ERROR_CODES } from '@/features/profile/utils/errorCodes';
import { SaveButton } from './SaveButton';
import { SectionFooter } from './SectionFooter';
import { WarningsPanel } from './WarningsPanel';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AccountSection: React.FC = () => {
  const { user } = useAuth();
  const { isSelfHosted } = useSystem();
  // Background refresh of the signed-in user (limits, license) when the screen opens.
  // `getMe` writes the result into `useAuth().user`, so nothing else reads `data` here.
  const { isFetching: refreshing } = useGetMeQuery();
  const [updateProfile, { isLoading: saving }] = useUpdateProfileMutation();

  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [takenEmail, setTakenEmail] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  // Follow the stored values when they really change (a save, a refresh with new data),
  // not on every new user object, so a background refresh never wipes what is typed.
  const storedName = user?.name;
  const storedEmail = user?.email;
  useEffect(() => {
    if (storedName !== undefined) {
      setName(storedName);
    }
  }, [storedName]);
  useEffect(() => {
    if (storedEmail !== undefined) {
      setEmail(storedEmail);
    }
  }, [storedEmail]);

  const trimmedName = name.trim();
  const trimmedEmail = email.trim();
  const dirty = !!user && (trimmedName !== user.name || trimmedEmail !== user.email);
  const nameError = dirty && !trimmedName ? 'Enter your name.' : undefined;
  const emailError = !dirty
    ? undefined
    : !EMAIL_RE.test(trimmedEmail)
      ? 'Enter an email address like you@example.com.'
      : takenEmail && takenEmail.toLowerCase() === trimmedEmail.toLowerCase()
        ? 'Another account already uses this email.'
        : undefined;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty || nameError || emailError) {
      return;
    }
    try {
      await updateProfile({ name: trimmedName, email: trimmedEmail }).unwrap();
      setTakenEmail(null);
      setSavedAt(Date.now());
      toast.success('Profile updated');
    } catch (err) {
      if (isCancelledError(err)) {
        return;
      }
      if (getApiErrorCode(err) === PROFILE_ERROR_CODES.EMAIL_IN_USE) {
        setTakenEmail(trimmedEmail);
      }
      toast.error(getApiErrorMessage(err, 'Could not update your profile. Try again.'));
    }
  };

  const onReset = () => {
    setName(user?.name ?? '');
    setEmail(user?.email ?? '');
    setTakenEmail(null);
  };

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  return (
    <div className="space-y-6">
      <Panel>
        <PanelHeader
          title="Profile"
          description="Your name appears to people you share apps with. You sign in with this email."
        />
        <form onSubmit={onSubmit} noValidate>
          <PanelBody className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name" error={nameError}>
              {(p) => (
                <Input
                  {...p}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  placeholder="Jane Doe"
                />
              )}
            </Field>
            <Field label="Email" error={emailError}>
              {(p) => (
                <Input
                  {...p}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="jane@example.com"
                />
              )}
            </Field>
          </PanelBody>
          <SectionFooter note={dirty ? 'You have unsaved changes.' : undefined}>
            {dirty && (
              <Button variant="ghost" onClick={onReset} disabled={saving}>
                Discard
              </Button>
            )}
            <SaveButton
              type="submit"
              loading={saving}
              savedAt={savedAt}
              disabled={!dirty || !!nameError || !!emailError}
            >
              Save changes
            </SaveButton>
          </SectionFooter>
        </form>
      </Panel>

      <WarningsPanel />

      <Panel>
        <PanelHeader
          title="Access"
          description="Set by a super admin. After a change, sign out and back in to pick it up."
          actions={
            refreshing ? (
              <span className="flex items-center gap-1.5 text-xs text-ink-muted" role="status">
                <Spinner size={12} />
                Refreshing
              </span>
            ) : undefined
          }
        />
        <PanelBody className="py-2">
          <DescriptionList
            items={[
              {
                label: 'Role',
                value: isSuperAdmin ? (
                  <Badge tone="primary">Super admin</Badge>
                ) : (
                  <Badge>Admin</Badge>
                ),
              },
              {
                label: 'Account status',
                value: (
                  <StatusBadge
                    status={user?.status}
                    label={
                      user?.status === 'APPROVED'
                        ? 'Approved'
                        : user?.status === 'PENDING'
                          ? 'Waiting for approval'
                          : user?.status === 'BANNED'
                            ? 'Banned'
                            : undefined
                    }
                  />
                ),
              },
              {
                label: 'App limit',
                value: (
                  <span className="tabular">
                    {typeof user?.app_limit === 'number' ? user.app_limit : 'Unlimited'}
                  </span>
                ),
              },
              {
                label: 'Cron job limit',
                value: (
                  <span className="tabular">
                    {typeof user?.cron_job_limit === 'number' ? user.cron_job_limit : 'Unlimited'}
                  </span>
                ),
              },
              {
                label: 'Installation',
                value: isSelfHosted ? 'Self-hosted' : 'Vibe Message cloud',
              },
              {
                label: 'Account id',
                value: <code className="font-mono text-xs text-ink-soft">{user?.id ?? '-'}</code>,
              },
            ]}
          />
        </PanelBody>
      </Panel>
    </div>
  );
};
