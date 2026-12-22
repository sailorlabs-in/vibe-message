import request from 'supertest';
import type { Test } from 'supertest';

import type { TestApp } from './test-app';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/**
 * Supertest call against /api, signed in with a Bearer `token` when given.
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
    req = req.set('Authorization', `Bearer ${token}`);
  }
  if (body !== undefined && method !== 'get') {
    req = req.send(body as object);
  }
  return req;
}

/** Unwraps the `{ success, data }` envelope. */
export const data = <T = any>(res: { body: { data: T } }): T => res.body.data;
