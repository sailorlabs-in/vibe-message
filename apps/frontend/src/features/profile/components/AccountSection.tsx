import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '@/context/AuthContext';
import { useSystem } from '@/context/SystemContext';
import { useAppDispatch } from '@/store/store';
import { updateUserProfile } from '@/store/slices/authSlice';
import {
  Badge,
  Button,
  DescriptionList,
  Field,
  Input,
  Panel,
  PanelBody,
  PanelHeader,
  StatusBadge,
} from '@/components/ui';
import { SectionFooter } from './SectionFooter';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AccountSection: React.FC = () => {
  const { user } = useAuth();
  const { isSelfHosted } = useSystem();
  const dispatch = useAppDispatch();
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
    }
  }, [user]);

  const trimmedName = name.trim();
  const trimmedEmail = email.trim();
  const dirty = !!user && (trimmedName !== user.name || trimmedEmail !== user.email);
  const nameError = dirty && !trimmedName ? 'Enter your name.' : undefined;
  const emailError =
    dirty && !EMAIL_RE.test(trimmedEmail)
      ? 'Enter an email address like you@example.com.'
      : undefined;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty || nameError || emailError) {
      return;
    }
    setSaving(true);
    const result = await dispatch(updateUserProfile({ name: trimmedName, email: trimmedEmail }));
    setSaving(false);
    if (updateUserProfile.fulfilled.match(result)) {
      toast.success('Profile updated');
    } else {
      toast.error(result.payload ?? 'Could not update your profile. Try again.');
    }
  };

  const onReset = () => {
    setName(user?.name ?? '');
    setEmail(user?.email ?? '');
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
            <Button type="submit" loading={saving} disabled={!dirty || !!nameError || !!emailError}>
              Save changes
            </Button>
          </SectionFooter>
        </form>
      </Panel>

      <Panel>
        <PanelHeader
          title="Access"
          description="Set by a super admin. After a change, sign out and back in to pick it up."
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
