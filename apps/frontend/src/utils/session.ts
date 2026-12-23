/**
 * The dashboard session lives in httpOnly cookies (`vm_at`, `vm_rt`) that JavaScript cannot
 * read. This module keeps a non-secret hint in localStorage that a session probably exists, so
 * the app only asks `/auth/me` on boot when there is something to restore, and announces when
 * the gateway says the session is gone.
 */

const SESSION_HINT_KEY = 'vm_session';
/** Where older builds kept the Bearer token. Removed on boot; it no longer signs anyone in. */
const LEGACY_TOKEN_KEY = 'token';

/** Fired on `window` when a refresh fails: the cookies are gone and the user must sign in. */
export const SESSION_EXPIRED_EVENT = 'vm:session-expired';

const storage = (): Storage | null => (typeof window === 'undefined' ? null : window.localStorage);

export const hasSessionHint = (): boolean => storage()?.getItem(SESSION_HINT_KEY) === '1';

export const setSessionHint = (): void => {
  storage()?.setItem(SESSION_HINT_KEY, '1');
};

export const clearSessionHint = (): void => {
  storage()?.removeItem(SESSION_HINT_KEY);
};

/** Drops the Bearer token older builds stored. Safe to call more than once. */
export const removeLegacyToken = (): void => {
  storage()?.removeItem(LEGACY_TOKEN_KEY);
};

/** Clears the hint and tells listeners (the auth provider) that the session ended. */
export const announceSessionExpired = (): void => {
  clearSessionHint();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
  }
};

type SignOutTask = () => Promise<void>;
const signOutTasks = new Set<SignOutTask>();
/** How long sign-out waits for cleanup tasks before ending the session anyway. */
const SIGN_OUT_TASK_TIMEOUT_MS = 2000;

/**
 * Registers work that must run while the user is still signed in, right before an explicit
 * sign-out (for example removing this browser from the dashboard's push notifications).
 * Returns the unregister function.
 */
export const beforeSignOut = (task: SignOutTask): (() => void) => {
  signOutTasks.add(task);
  return () => signOutTasks.delete(task);
};

/** Runs every {@link beforeSignOut} task; failures and slow tasks never block signing out. */
export const runSignOutTasks = async (): Promise<void> => {
  if (signOutTasks.size === 0) {
    return;
  }
  const tasks = Promise.allSettled([...signOutTasks].map((task) => task()));
  await Promise.race([tasks, new Promise((r) => setTimeout(r, SIGN_OUT_TASK_TIMEOUT_MS))]);
};

/** Subscribes to {@link SESSION_EXPIRED_EVENT}; returns the unsubscribe function. */
export const onSessionExpired = (listener: () => void): (() => void) => {
  window.addEventListener(SESSION_EXPIRED_EVENT, listener);
  return () => window.removeEventListener(SESSION_EXPIRED_EVENT, listener);
};
