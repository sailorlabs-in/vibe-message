import { randomUUID } from 'crypto';

import { pw } from './crypto';
import { api, data, sessionCookie } from './http';
import type { TestApp } from './test-app';

export const DEFAULT_PASSWORD = 'Password@123';

/** Super admin seeded at boot from SUPER_ADMIN_* (see .env.test.example). */
export const superAdmin = () => ({
  email: process.env.SUPER_ADMIN_EMAIL as string,
  password: process.env.SUPER_ADMIN_PASSWORD as string,
});

/** Unique, lowercase e-mail for a new account. */
export const uniqueEmail = (prefix = 'user'): string =>
  `${prefix}_${Date.now().toString(36)}${randomUUID().slice(0, 6)}@example.com`;

/**
 * Logs in through POST /api/auth/login with an encrypted password. `token` is
 * the session Cookie header to pass to api().
 */
export async function login(
  t: TestApp,
  credentials: { email: string; password: string }
): Promise<{ token: string; user: any }> {
  const res = await api(t, 'post', '/auth/login', null, {
    email: credentials.email,
    password: pw(credentials.password),
  });
  if (![200, 201].includes(res.status)) {
    throw new Error(
      `Login failed for ${credentials.email}: ${res.status} ${JSON.stringify(res.body)}`
    );
  }
  return { token: sessionCookie(res), user: data(res).user };
}

export const loginSuperAdmin = (t: TestApp) => login(t, superAdmin());

/** Signs up a new (PENDING) user through POST /api/auth/signup. */
export async function signup(
  t: TestApp,
  overrides: Partial<{ name: string; email: string; password: string }> = {}
) {
  const body = {
    name: overrides.name ?? `Test User ${randomUUID().slice(0, 6)}`,
    email: overrides.email ?? uniqueEmail(),
    password: overrides.password ?? DEFAULT_PASSWORD,
  };
  const res = await api(t, 'post', '/auth/signup', null, { ...body, password: pw(body.password) });
  return { res, ...body, id: res.body?.data?.user?.id as number, token: sessionCookie(res) };
}
