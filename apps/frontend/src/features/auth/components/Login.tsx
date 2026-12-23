import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button, Callout, Checkbox, Field, Input } from '@/components/ui';
import { useSystem } from '@/context/SystemContext';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { clearError, loginUser } from '@/store/slices/authSlice';
import { AuthHeader, AuthLink } from './AuthHeader';
import { PasswordInput } from './PasswordInput';
import { useAuthEntrance, useShake } from '@/features/auth/hooks/useAuthMotion';
import {
  destinationFor,
  validateEmail,
  type AuthLocationState,
} from '@/features/auth/utils/authForm';

interface LoginErrors {
  email?: string;
  password?: string;
}

export const Login: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const { user, loading, error } = useAppSelector((state) => state.auth);
  const { hideForgotPassword } = useSystem();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [keepMeSignedIn, setKeepMeSignedIn] = useState(false);
  const [errors, setErrors] = useState<LoginErrors>({});
  const [attempted, setAttempted] = useState(false);
  const { ref: submitRef, shake } = useShake();
  const screenRef = useAuthEntrance();

  const passwordResetSuccess = !!(location.state as AuthLocationState | null)?.passwordResetSuccess;

  useEffect(() => {
    dispatch(clearError());
  }, [dispatch]);

  // Signed in already, or just signed in: approved users go on, everyone else to /pending.
  useEffect(() => {
    if (user) {
      navigate(destinationFor(user, location.state), { replace: true });
    }
  }, [user, navigate, location.state]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: LoginErrors = {
      email: validateEmail(email),
      password: password ? undefined : 'Enter your password.',
    };
    setErrors(next);
    if (next.email || next.password) {
      shake();
      return;
    }
    setAttempted(true);
    const result = await dispatch(loginUser({ email: email.trim(), password, keepMeSignedIn }));
    if (loginUser.rejected.match(result)) {
      shake();
    }
  };

  return (
    <div ref={screenRef}>
      <AuthHeader title="Sign in">Use the email and password you signed up with.</AuthHeader>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {passwordResetSuccess && !attempted && (
          <Callout tone="ok" title="Password changed">
            Sign in with your new password.
          </Callout>
        )}
        {attempted && error && (
          <Callout tone="bad" title="Could not sign you in">
            {error}
          </Callout>
        )}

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
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errors.email) {
                  setErrors((prev) => ({ ...prev, email: undefined }));
                }
              }}
            />
          )}
        </Field>

        <Field
          label="Password"
          error={errors.password}
          aside={
            hideForgotPassword ? undefined : (
              <AuthLink to="/forgot-password" className="text-xs">
                Forgot password?
              </AuthLink>
            )
          }
        >
          {(p) => (
            <PasswordInput
              {...p}
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) {
                  setErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
            />
          )}
        </Field>

        <Checkbox
          name="keep-me-signed-in"
          label="Keep me signed in"
          description="Stay signed in on this device after you close the browser. Leave it off on a shared computer."
          checked={keepMeSignedIn}
          onChange={(e) => setKeepMeSignedIn(e.target.checked)}
        />

        <div ref={submitRef} className="pt-1">
          <Button type="submit" size="lg" loading={loading} className="w-full">
            Sign in
          </Button>
        </div>
      </form>

      <p className="mt-8 text-sm text-ink-soft">
        New to Vibe Message? <AuthLink to="/signup">Create account</AuthLink>
      </p>
    </div>
  );
};
