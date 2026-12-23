import React, { useState } from 'react';
import { RiArrowLeftLine } from '@remixicon/react';
import { Button, ButtonLink, Callout, Field, Input } from '@/components/ui';
import { useSystem } from '@/context/SystemContext';
import { getApiErrorMessage, isCancelledError, useForgotPasswordMutation } from '@/store/api';
import { AuthHeader, AuthLink } from './AuthHeader';
import { SuccessMark } from './SuccessMark';
import { useAuthEntrance, useShake } from '@/features/auth/hooks/useAuthMotion';
import { validateEmail } from '@/features/auth/utils/authForm';

export const ForgotPassword: React.FC = () => {
  const { hideForgotPassword } = useSystem();
  const [requestResetLink, { isLoading, error, reset: resetRequest }] = useForgotPasswordMutation();

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string>();
  const [submitted, setSubmitted] = useState(false);
  const { ref: submitRef, shake } = useShake();
  const screenRef = useAuthEntrance(hideForgotPassword ? 'disabled' : submitted ? 'sent' : 'form');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const invalid = validateEmail(email);
    setEmailError(invalid);
    if (invalid) {
      shake();
      return;
    }
    try {
      await requestResetLink({ email: email.trim() }).unwrap();
      setSubmitted(true);
    } catch (err) {
      if (!isCancelledError(err)) {
        shake();
      }
    }
  };

  const startOver = () => {
    setSubmitted(false);
    setEmail('');
    setEmailError(undefined);
    resetRequest();
  };

  if (hideForgotPassword) {
    return (
      <div ref={screenRef}>
        <AuthHeader title="Password reset is off">
          This install does not send reset emails. Ask your administrator to set a new password for
          you.
        </AuthHeader>
        <ButtonLink to="/login" variant="secondary" icon={<RiArrowLeftLine size={16} />}>
          Back to sign in
        </ButtonLink>
      </div>
    );
  }

  return (
    <div ref={screenRef}>
      {submitted ? (
        <>
          <SuccessMark />
          <AuthHeader title="Check your inbox">
            If <strong className="font-semibold text-ink">{email.trim()}</strong> has an account, a
            reset link is on its way. It works once and expires in 15 minutes.
          </AuthHeader>
          <div className="flex flex-col gap-3 sm:flex-row">
            <ButtonLink to="/login" variant="primary" icon={<RiArrowLeftLine size={16} />}>
              Back to sign in
            </ButtonLink>
            <Button variant="ghost" onClick={startOver}>
              Use a different email
            </Button>
          </div>
          <p className="mt-8 text-sm text-ink-muted">
            Nothing after a few minutes? Check your spam folder, then try again.
          </p>
        </>
      ) : (
        <>
          <AuthHeader title="Reset your password">
            Enter the email you signed up with. We will send you a link to set a new password.
          </AuthHeader>

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {error && !isCancelledError(error) && (
              <Callout tone="bad" title="Could not send the reset link">
                {getApiErrorMessage(error, 'Could not send the reset link. Try again.')}
              </Callout>
            )}

            <Field label="Email" error={emailError}>
              {(p) => (
                <Input
                  {...p}
                  type="email"
                  name="email"
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) {
                      setEmailError(undefined);
                    }
                  }}
                />
              )}
            </Field>

            <div ref={submitRef} className="pt-1">
              <Button type="submit" size="lg" loading={isLoading} className="w-full">
                Send reset link
              </Button>
            </div>
          </form>

          <p className="mt-8 text-sm text-ink-soft">
            Remembered it? <AuthLink to="/login">Sign in</AuthLink>
          </p>
        </>
      )}
    </div>
  );
};
