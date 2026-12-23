import type { User } from '@/types';

/** Matches the backend's minimums (`@MinLength(6)`); sign-up asks for a little more. */
export const SIGNUP_PASSWORD_MIN = 8;
export const RESET_PASSWORD_MIN = 6;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(value: string): string | undefined {
  const email = value.trim();
  if (!email) {
    return 'Enter your email address.';
  }
  if (!EMAIL_RE.test(email)) {
    return 'Enter a full email address, like name@company.com.';
  }
  return undefined;
}

export function validateNewPassword(value: string, min: number): string | undefined {
  if (!value) {
    return 'Enter a password.';
  }
  if (value.length < min) {
    return `Use at least ${min} characters.`;
  }
  return undefined;
}

export function validateConfirm(password: string, confirm: string): string | undefined {
  if (!confirm) {
    return 'Type the password again to confirm it.';
  }
  if (password !== confirm) {
    return 'Passwords do not match. Type the same password in both fields.';
  }
  return undefined;
}

/** Router state the auth screens read: ProtectedRoute sets `from`, ResetPassword sets the flag. */
export interface AuthLocationState {
  from?: string;
  passwordResetSuccess?: boolean;
}

/** Routes that must never be the "return to" target after signing in. */
const NO_RETURN = ['/login', '/signup', '/pending', '/forgot-password', '/reset-password'];

/**
 * Where a signed-in user goes from an auth screen: not-yet-approved and banned users to
 * /pending, everyone else back to the page they were sent away from, or the dashboard.
 */
export function destinationFor(user: User, state: unknown): string {
  if (user.role !== 'SUPER_ADMIN' && user.status !== 'APPROVED') {
    return '/pending';
  }
  const from = (state as AuthLocationState | null)?.from;
  if (typeof from === 'string' && from.startsWith('/') && !NO_RETURN.includes(from)) {
    return from;
  }
  return '/dashboard';
}

/** `error.response.data.message` from an Axios error, or the fallback. */
export function apiErrorMessage(err: unknown, fallback: string): string {
  const message = (err as { response?: { data?: { message?: unknown } } } | null)?.response?.data
    ?.message;
  return typeof message === 'string' && message ? message : fallback;
}
