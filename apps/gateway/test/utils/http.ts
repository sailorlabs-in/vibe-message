import request from 'supertest';
import type { Test } from 'supertest';

import type { TestApp } from './test-app';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/**
 * Supertest call against /api. `token` is a session Cookie header (from
 * login() / sessionCookie()), sent as the browser would.
 */
export function api(
  t: TestApp,
  method: Method,
  path: string,
  token?: string | null,
  body?: unknown
): Test {
  const url = `/api${path.startsWith('/') ? path : `/${path}`}`;
  let req = request(t.server)[method](url);
  if (token) {
    req = req.set('Cookie', token);
  }
  if (body !== undefined && method !== 'get') {
    req = req.send(body as object);
  }
  return req;
}

/** Unwraps the `{ success, data }` envelope. */
export const data = <T = any>(res: { body: { data: T } }): T => res.body.data;

/**
 * The Cookie header a browser would send back after a response that set the
 * session cookies (vm_at, vm_rt). Empty string when none were set.
 */
export function sessionCookie(res: { headers: Record<string, unknown> }): string {
  const raw = res.headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  return list
    .map((cookie: string) => cookie.split(';')[0])
    .filter((pair) => /^vm_(at|rt)=./.test(pair))
    .join('; ');
}
