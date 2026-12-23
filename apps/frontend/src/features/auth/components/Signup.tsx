import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button, Callout, Field, Input } from '@/components/ui';
import { useSystem } from '@/context/SystemContext';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { clearError, signupUser } from '@/store/slices/authSlice';
import { AuthHeader, AuthLink } from './AuthHeader';
import { PasswordInput } from './PasswordInput';
import { useAuthEntrance, useShake } from '@/features/auth/hooks/useAuthMotion';
import {
  AUTH_ERROR_CODES,
  SIGNUP_PASSWORD_MIN,
  destinationFor,
  validateConfirm,
  validateEmail,
  validateNewPassword,
} from '@/features/auth/utils/authForm';

interface SignupErrors {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

type SignupField = keyof SignupErrors;

export const Signup: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const { user, loading, error, errorCode } = useAppSelector((state) => state.auth);
  const { isSelfHosted, hideEmailVerification } = useSystem();

  const [values, setValues] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState<SignupErrors>({});
  const [attempted, setAttempted] = useState(false);
  const { ref: submitRef, shake } = useShake();
  const screenRef = useAuthEntrance();

  useEffect(() => {
    dispatch(clearError());
  }, [dispatch]);

  // Self-hosted sign-ups come back APPROVED and go to the dashboard; cloud sign-ups are
  // PENDING and go to /pending. Also covers opening /signup while already signed in.
  useEffect(() => {
    if (user) {
      navigate(destinationFor(user, location.state), { replace: true });
    }
  }, [user, navigate, location.state]);

  const update = (field: SignupField) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: SignupErrors = {
      name: values.name.trim() ? undefined : 'Enter your name.',
      email: validateEmail(values.email),
      password: validateNewPassword(values.password, SIGNUP_PASSWORD_MIN),
      confirmPassword: validateConfirm(values.password, values.confirmPassword),
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) {
      shake();
      return;
    }
    setAttempted(true);
    const result = await dispatch(
      signupUser({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      })
    );
    if (signupUser.rejected.match(result)) {
      // The server checks the length again after decrypting: show its message on the field.
      if (result.payload?.errorCode === AUTH_ERROR_CODES.WEAK_PASSWORD) {
        setErrors((prev) => ({ ...prev, password: result.payload?.message }));
      }
      shake();
    }
  };

  const context = isSelfHosted
    ? 'Accounts on this install are ready to use as soon as you create them.'
    : hideEmailVerification
      ? 'An administrator approves new accounts before you can start sending.'
      : 'We will email you a link to verify your address before you start sending.';

  return (
    <div ref={screenRef}>
      <AuthHeader title="Create account">{context}</AuthHeader>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {attempted && error && errorCode !== AUTH_ERROR_CODES.WEAK_PASSWORD && (
          <Callout tone="bad" title="Could not create your account">
            {error}
          </Callout>
        )}

        <Field label="Name" error={errors.name}>
          {(p) => (
            <Input
              {...p}
              name="name"
              autoComplete="name"
              value={values.name}
              onChange={update('name')}
            />
          )}
        </Field>

        <Field label="Email" error={errors.email}>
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
              value={values.email}
              onChange={update('email')}
            />
          )}
        </Field>

        <Field
          label="Password"
          error={errors.password}
          hint={`At least ${SIGNUP_PASSWORD_MIN} characters. Mixing upper and lower case letters and numbers makes it stronger.`}
        >
          {(p) => (
            <PasswordInput
              {...p}
              name="new-password"
              autoComplete="new-password"
              value={values.password}
              onChange={update('password')}
            />
          )}
        </Field>

        <Field label="Confirm password" error={errors.confirmPassword}>
          {(p) => (
            <PasswordInput
              {...p}
              name="confirm-password"
              autoComplete="new-password"
              value={values.confirmPassword}
              onChange={update('confirmPassword')}
            />
          )}
        </Field>

        <div ref={submitRef} className="pt-1">
          <Button type="submit" size="lg" loading={loading} className="w-full">
            Create account
          </Button>
        </div>
      </form>

      <p className="mt-8 text-sm text-ink-soft">
        Already have an account? <AuthLink to="/login">Sign in</AuthLink>
      </p>
    </div>
  );
};
