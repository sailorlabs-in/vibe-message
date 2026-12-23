import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { RiArrowLeftLine } from '@remixicon/react';
import { Button, ButtonLink, Callout, Field } from '@/components/ui';
import { useSystem } from '@/context/SystemContext';
import {
  getApiErrorCode,
  getApiErrorMessage,
  isCancelledError,
  useResetPasswordMutation,
} from '@/store/api';
import { AuthHeader, AuthLink } from './AuthHeader';
import { PasswordInput } from './PasswordInput';
import { useAuthEntrance, useShake } from '@/features/auth/hooks/useAuthMotion';
import {
  AUTH_ERROR_CODES,
  RESET_PASSWORD_MIN,
  validateConfirm,
  validateNewPassword,
  type AuthLocationState,
} from '@/features/auth/utils/authForm';

interface ResetErrors {
  newPassword?: string;
  confirmPassword?: string;
}

export const ResetPassword: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const navigate = useNavigate();
  const { hideForgotPassword } = useSystem();
  const [submitNewPassword, { isLoading, error }] = useResetPasswordMutation();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<ResetErrors>({});
  const { ref: submitRef, shake } = useShake();
  const screenRef = useAuthEntrance(token ? 'form' : 'missing-token');

  if (!token) {
    return (
      <div ref={screenRef}>
        <AuthHeader title="This reset link is incomplete">
          The link is missing its token. Open the newest reset email and use the full link, or
          request a new one.
        </AuthHeader>
        {hideForgotPassword ? (
          <ButtonLink to="/login" variant="secondary" icon={<RiArrowLeftLine size={16} />}>
            Back to sign in
          </ButtonLink>
        ) : (
          <ButtonLink to="/forgot-password">Request a new link</ButtonLink>
        )}
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: ResetErrors = {
      newPassword: validateNewPassword(newPassword, RESET_PASSWORD_MIN),
      confirmPassword: validateConfirm(newPassword, confirmPassword),
    };
    setErrors(next);
    if (next.newPassword || next.confirmPassword) {
      shake();
      return;
    }
    try {
      await submitNewPassword({ token, newPassword }).unwrap();
      const state: AuthLocationState = { passwordResetSuccess: true };
      navigate('/login', { state });
    } catch (err) {
      if (isCancelledError(err)) {
        return;
      }
      // The server checks the length again after decrypting: show its message on the field.
      if (getApiErrorCode(err) === AUTH_ERROR_CODES.WEAK_PASSWORD) {
        setErrors((prev) => ({ ...prev, newPassword: getApiErrorMessage(err) }));
      }
      shake();
    }
  };

  return (
    <div ref={screenRef}>
      <AuthHeader title="Set new password">
        Choose a password you do not use anywhere else. The reset link stops working once it is set.
      </AuthHeader>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {error &&
          !isCancelledError(error) &&
          getApiErrorCode(error) !== AUTH_ERROR_CODES.WEAK_PASSWORD && (
            <Callout tone="bad" title="Could not set your password">
              {getApiErrorMessage(
                error,
                'Could not set your password. Request a new link and try again.'
              )}
            </Callout>
          )}

        <Field
          label="New password"
          error={errors.newPassword}
          hint={`At least ${RESET_PASSWORD_MIN} characters.`}
        >
          {(p) => (
            <PasswordInput
              {...p}
              name="new-password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (errors.newPassword) {
                  setErrors((prev) => ({ ...prev, newPassword: undefined }));
                }
              }}
            />
          )}
        </Field>

        <Field label="Confirm new password" error={errors.confirmPassword}>
          {(p) => (
            <PasswordInput
              {...p}
              name="confirm-password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (errors.confirmPassword) {
                  setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                }
              }}
            />
          )}
        </Field>

        <div ref={submitRef} className="pt-1">
          <Button type="submit" size="lg" loading={isLoading} className="w-full">
            Set new password
          </Button>
        </div>
      </form>

      <div className="mt-8 flex flex-col gap-2 text-sm text-ink-soft">
        {!hideForgotPassword && (
          <p>
            Link expired? <AuthLink to="/forgot-password">Request a new link</AuthLink>
          </p>
        )}
        <p>
          <AuthLink to="/login">Back to sign in</AuthLink>
        </p>
      </div>
    </div>
  );
};
