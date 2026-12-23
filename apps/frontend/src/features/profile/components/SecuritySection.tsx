import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { RiCheckboxCircleFill, RiCheckboxBlankCircleLine } from '@remixicon/react';
import { useAppDispatch } from '@/store/store';
import { changeUserPassword } from '@/store/slices/authSlice';
import { Button, Field, Panel, PanelBody, PanelHeader } from '@/components/ui';
import { cn } from '@/utils/cn';
import { PasswordInput } from './PasswordInput';
import { SectionFooter } from './SectionFooter';

const MIN_LENGTH = 6;

const Requirement: React.FC<{ met: boolean; children: React.ReactNode }> = ({ met, children }) => (
  <li className={cn('flex items-center gap-2 text-xs', met ? 'text-ok' : 'text-ink-muted')}>
    {met ? <RiCheckboxCircleFill size={16} /> : <RiCheckboxBlankCircleLine size={16} />}
    {children}
  </li>
);

export const SecuritySection: React.FC = () => {
  const dispatch = useAppDispatch();
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const longEnough = newPassword.length >= MIN_LENGTH;
  const matches = !!newPassword && newPassword === confirmPassword;
  const dirty = !!(oldPassword || newPassword || confirmPassword);
  const complete = !!oldPassword && !!newPassword && !!confirmPassword;

  const reset = () => {
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('The new passwords do not match.');
      return;
    }
    if (!longEnough) {
      toast.error(`Use at least ${MIN_LENGTH} characters for the new password.`);
      return;
    }
    setSaving(true);
    const result = await dispatch(changeUserPassword({ oldPassword, newPassword }));
    setSaving(false);
    if (changeUserPassword.fulfilled.match(result)) {
      toast.success('Password changed');
      reset();
    } else {
      toast.error(result.payload ?? 'Could not change your password. Check the current one.');
    }
  };

  return (
    <Panel>
      <PanelHeader
        title="Password"
        description="Enter your current password, then choose a new one."
      />
      <form onSubmit={onSubmit} noValidate>
        <PanelBody className="max-w-md space-y-5">
          <Field label="Current password">
            {(p) => (
              <PasswordInput
                {...p}
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                autoComplete="current-password"
              />
            )}
          </Field>
          <Field label="New password">
            {(p) => (
              <PasswordInput
                {...p}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                minLength={MIN_LENGTH}
              />
            )}
          </Field>
          <Field
            label="Confirm new password"
            error={
              confirmPassword && !matches ? 'This does not match the new password.' : undefined
            }
          >
            {(p) => (
              <PasswordInput
                {...p}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                minLength={MIN_LENGTH}
              />
            )}
          </Field>
          <ul className="space-y-1.5" aria-label="Password requirements">
            <Requirement met={longEnough}>At least {MIN_LENGTH} characters</Requirement>
            <Requirement met={matches}>Both new passwords match</Requirement>
          </ul>
        </PanelBody>
        <SectionFooter>
          {dirty && (
            <Button variant="ghost" onClick={reset} disabled={saving}>
              Clear
            </Button>
          )}
          <Button type="submit" loading={saving} disabled={!complete}>
            Change password
          </Button>
        </SectionFooter>
      </form>
    </Panel>
  );
};
