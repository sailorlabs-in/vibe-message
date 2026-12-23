import React, { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  getApiErrorCode,
  getApiErrorMessage,
  isCancelledError,
  useChangePasswordMutation,
} from '@/store/api';
import { Button, Field, Panel, PanelBody, PanelHeader } from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';
import { PROFILE_ERROR_CODES } from '@/features/profile/utils/errorCodes';
import { PasswordInput } from './PasswordInput';
import { SaveButton } from './SaveButton';
import { SectionFooter } from './SectionFooter';

const MIN_LENGTH = 6;

/**
 * One password rule. When it becomes true the disc fills with a pop and the check draws
 * itself on; when it stops being true the check retracts. First render sets the state
 * without animating.
 */
const Requirement: React.FC<{ met: boolean; children: React.ReactNode }> = ({ met, children }) => {
  const root = useRef<HTMLLIElement>(null);
  const first = useRef(true);

  useGSAP(
    () => {
      const q = gsap.utils.selector(root);
      const fill = q('[data-fill]');
      const tick = q('[data-tick]');
      const final = { fill: { scale: met ? 1 : 0 }, tick: { strokeDashoffset: met ? 0 : 1 } };
      if (first.current || motion.reduced()) {
        first.current = false;
        gsap.set(fill, { ...final.fill, svgOrigin: '8 8' });
        gsap.set(tick, final.tick);
        return;
      }
      if (met) {
        gsap
          .timeline()
          .fromTo(
            fill,
            { scale: 0 },
            { scale: 1, svgOrigin: '8 8', duration: DUR.enter, ease: EASE.spring }
          )
          .fromTo(
            tick,
            { strokeDashoffset: 1 },
            { strokeDashoffset: 0, duration: 0.28, ease: EASE.out },
            '-=0.1'
          );
      } else {
        gsap
          .timeline()
          .to(tick, { strokeDashoffset: 1, duration: DUR.exit, ease: EASE.in })
          .to(fill, { scale: 0, svgOrigin: '8 8', duration: DUR.exit, ease: EASE.in }, '<0.04');
      }
    },
    { dependencies: [met], scope: root }
  );

  return (
    <li
      ref={root}
      className={cn(
        'flex items-center gap-2 text-xs transition-colors duration-200',
        met ? 'text-ok' : 'text-ink-muted'
      )}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
        <circle
          cx="8"
          cy="8"
          r="6.75"
          stroke="currentColor"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />
        <circle data-fill cx="8" cy="8" r="7.5" fill="currentColor" />
        <path
          data-tick
          d="M4.9 8.3l2.1 2.1 4.1-4.5"
          pathLength={1}
          strokeDasharray="1"
          className="stroke-surface"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span>{children}</span>
      <span className="sr-only">{met ? '(done)' : '(not yet)'}</span>
    </li>
  );
};

export const SecuritySection: React.FC = () => {
  const [changePassword, { isLoading: saving }] = useChangePasswordMutation();
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [wrongCurrent, setWrongCurrent] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const currentRef = useRef<HTMLInputElement>(null);

  const longEnough = newPassword.length >= MIN_LENGTH;
  const matches = !!newPassword && newPassword === confirmPassword;
  const dirty = !!(oldPassword || newPassword || confirmPassword);
  const complete = !!oldPassword && !!newPassword && !!confirmPassword;
  const currentError =
    wrongCurrent !== null && wrongCurrent === oldPassword
      ? 'This is not your current password.'
      : undefined;

  const reset = () => {
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setWrongCurrent(null);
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
    try {
      await changePassword({ oldPassword, newPassword }).unwrap();
      reset();
      setSavedAt(Date.now());
      toast.success('Password changed');
    } catch (err) {
      if (isCancelledError(err)) {
        return;
      }
      if (getApiErrorCode(err) === PROFILE_ERROR_CODES.INVALID_CURRENT_PASSWORD) {
        setWrongCurrent(oldPassword);
        currentRef.current?.focus();
        currentRef.current?.select();
      }
      // `auth.weak-password` and `auth.unreadable-password` carry a message meant for the user.
      toast.error(
        getApiErrorMessage(err, 'Could not change your password. Check the current one.')
      );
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
          <Field label="Current password" error={currentError}>
            {(p) => (
              <PasswordInput
                {...p}
                ref={currentRef}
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
          <SaveButton
            type="submit"
            loading={saving}
            savedAt={savedAt}
            savedLabel="Changed"
            disabled={!complete || !!currentError}
          >
            Change password
          </SaveButton>
        </SectionFooter>
      </form>
    </Panel>
  );
};
