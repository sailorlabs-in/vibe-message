import request from 'supertest';

import { pw } from '../utils/crypto';
import { sessionCookie } from '../utils/http';
import { createTestApp, type TestApp } from '../utils/test-app';
import { DEFAULT_PASSWORD, signup, uniqueEmail } from '../utils/users';

/** Raw Set-Cookie lines of a response. */
const setCookies = (res: request.Response): string[] => {
  const raw = res.headers['set-cookie'] as unknown;
  return Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
};
const cookieLine = (res: request.Response, name: string): string | undefined =>
  setCookies(res).find((line) => line.startsWith(`${name}=`));
/** Only the refresh cookie, as the browser sends it to /api/auth/*. */
const refreshOnly = (cookie: string): string =>
  cookie
    .split('; ')
    .filter((pair) => pair.startsWith('vm_rt='))
    .join('; ');

describe('Cookie sessions and encrypted passwords (E2E)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  const loginAs = (email: string, password: string, keepMeSignedIn?: boolean) =>
    request(t.server)
      .post('/api/auth/login')
      .send({ email, password: pw(password), keepMeSignedIn });

  const me = (cookie: string) => request(t.server).get('/api/auth/me').set('Cookie', cookie);

  it('GET /api/crypto/public-key returns the PEM key; POST /api/crypto/encrypt works outside production', async () => {
    const res = await request(t.server).get('/api/crypto/public-key');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.algorithm).toBe('RSA-OAEP-256');
    expect(res.body.data.publicKey).toContain('-----BEGIN PUBLIC KEY-----');

    const { email } = await signup(t);
    const enc = await request(t.server)
      .post('/api/crypto/encrypt')
      .send({ password: DEFAULT_PASSWORD });
    expect(enc.status).toBe(200);
    const login = await request(t.server)
      .post('/api/auth/login')
      .send({ email, password: enc.body.data.encryptedPassword });
    expect([200, 201]).toContain(login.status);

    const bad = await request(t.server).post('/api/crypto/encrypt').send({});
    expect(bad.status).toBe(404);
  });

  it('login sets signed httpOnly cookies; short-term sessions get no expiry, "keep me signed in" does', async () => {
    const { email } = await signup(t);

    const short = await loginAs(email, DEFAULT_PASSWORD);
    const at = cookieLine(short, 'vm_at') as string;
    const rt = cookieLine(short, 'vm_rt') as string;
    expect(at).toMatch(/^vm_at=s%3A/);
    expect(at).toMatch(/HttpOnly/i);
    expect(at).toMatch(/SameSite=Lax/i);
    expect(at).toMatch(/Path=\//);
    expect(at).not.toMatch(/Expires=|Max-Age=/i);
    expect(rt).toMatch(/Path=\/api\/auth/);
    expect(rt).toMatch(/HttpOnly/i);

    const long = await loginAs(email, DEFAULT_PASSWORD, true);
    expect(cookieLine(long, 'vm_at')).toMatch(/Max-Age=\d+/);
    expect(cookieLine(long, 'vm_rt')).toMatch(/Max-Age=\d+/);
  });

  it('rejects plain-text and unreadable passwords', async () => {
    const { email } = await signup(t);

    // Login hides why it failed.
    const plain = await request(t.server)
      .post('/api/auth/login')
      .send({ email, password: DEFAULT_PASSWORD });
    expect(plain.status).toBe(401);
    expect(plain.body.errorCode).toBe('auth.invalid-credentials');

    // Storing a password needs readable ciphertext and at least 6 characters.
    const unreadable = await request(t.server)
      .post('/api/auth/signup')
      .send({ name: 'X', email: uniqueEmail(), password: 'not-ciphertext' });
    expect(unreadable.status).toBe(400);
    expect(unreadable.body.errorCode).toBe('auth.unreadable-password');

    const weak = await request(t.server)
      .post('/api/auth/signup')
      .send({ name: 'X', email: uniqueEmail(), password: pw('abc') });
    expect(weak.status).toBe(400);
    expect(weak.body.errorCode).toBe('auth.weak-password');
  });

  it('POST /api/auth/refresh rotates the refresh token, and a reused one ends the session', async () => {
    const { email } = await signup(t);
    const cookie = sessionCookie(await loginAs(email, DEFAULT_PASSWORD));

    const refreshed = await request(t.server)
      .post('/api/auth/refresh')
      .set('Cookie', refreshOnly(cookie));
    expect(refreshed.status).toBe(200);
    expect(refreshed.body).toEqual({ success: true });
    const next = sessionCookie(refreshed);
    expect(next).toMatch(/vm_at=.+; vm_rt=.+/);
    expect(next).not.toBe(cookie);
    expect((await me(next)).status).toBe(200);

    // Inside the grace window the old token still yields an access token (parallel tabs)...
    const grace = await request(t.server)
      .post('/api/auth/refresh')
      .set('Cookie', refreshOnly(cookie));
    expect(grace.status).toBe(200);
    expect(cookieLine(grace, 'vm_rt')).toBeUndefined();

    // ...but once the new token has rotated too, the first one is a reuse: the session ends.
    const second = await request(t.server)
      .post('/api/auth/refresh')
      .set('Cookie', refreshOnly(next));
    expect(second.status).toBe(200);
    const reused = await request(t.server)
      .post('/api/auth/refresh')
      .set('Cookie', refreshOnly(cookie));
    expect(reused.status).toBe(401);
    expect(reused.body.errorCode).toBe('auth.session-expired');
    expect(cookieLine(reused, 'vm_at')).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect((await me(sessionCookie(second))).body.errorCode).toBe('auth.session-expired');
  });

  it('POST /api/auth/refresh without a cookie is 401 auth.session-expired', async () => {
    const res = await request(t.server).post('/api/auth/refresh');
    expect(res.status).toBe(401);
    expect(res.body.errorCode).toBe('auth.session-expired');
  });

  it('refresh reloads role and status from the database', async () => {
    const { email, id } = await signup(t);
    const cookie = sessionCookie(await loginAs(email, DEFAULT_PASSWORD));
    await t.dataSource.query(`UPDATE users SET status = 'APPROVED' WHERE id = $1`, [id]);

    // The old access token still carries PENDING: approved-only routes refuse it.
    expect((await request(t.server).get('/api/apps').set('Cookie', cookie)).status).toBe(403);

    const refreshed = sessionCookie(
      await request(t.server).post('/api/auth/refresh').set('Cookie', refreshOnly(cookie))
    );
    expect((await request(t.server).get('/api/apps').set('Cookie', refreshed)).status).toBe(200);
  });

  it('POST /api/auth/logout ends the session and clears the cookies', async () => {
    const { email } = await signup(t);
    const cookie = sessionCookie(await loginAs(email, DEFAULT_PASSWORD));
    expect((await me(cookie)).status).toBe(200);

    const out = await request(t.server).post('/api/auth/logout').set('Cookie', cookie);
    expect(out.status).toBe(200);
    expect(out.body).toEqual({ success: true });
    expect(cookieLine(out, 'vm_at')).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(cookieLine(out, 'vm_rt')).toMatch(/Expires=Thu, 01 Jan 1970/);

    expect((await me(cookie)).body.errorCode).toBe('auth.session-expired');
    const refresh = await request(t.server)
      .post('/api/auth/refresh')
      .set('Cookie', refreshOnly(cookie));
    expect(refresh.status).toBe(401);

    // Logging out without a session still succeeds.
    expect((await request(t.server).post('/api/auth/logout')).status).toBe(200);
  });

  it('changing the password signs out other sessions but keeps the current one', async () => {
    const { email } = await signup(t);
    const current = sessionCookie(await loginAs(email, DEFAULT_PASSWORD));
    const other = sessionCookie(await loginAs(email, DEFAULT_PASSWORD));

    const weak = await request(t.server)
      .patch('/api/auth/change-password')
      .set('Cookie', current)
      .send({ oldPassword: pw(DEFAULT_PASSWORD), newPassword: pw('123') });
    expect(weak.body.errorCode).toBe('auth.weak-password');

    const changed = await request(t.server)
      .patch('/api/auth/change-password')
      .set('Cookie', current)
      .send({ oldPassword: pw(DEFAULT_PASSWORD), newPassword: pw('Changed@123') });
    expect(changed.status).toBe(200);

    expect((await me(current)).status).toBe(200);
    expect((await me(other)).body.errorCode).toBe('auth.session-expired');
  });

  it('resetting the password and deleting the account sign out every session', async () => {
    const { email, id } = await signup(t);
    const cookie = sessionCookie(await loginAs(email, DEFAULT_PASSWORD));

    await t.redis.client.set('pwd_reset:session-reset-tok', String(id), 'EX', 60);
    const reset = await request(t.server)
      .post('/api/auth/reset-password')
      .send({ token: 'session-reset-tok', newPassword: pw('ResetDone@123') });
    expect(reset.status).toBe(201);
    expect((await me(cookie)).body.errorCode).toBe('auth.session-expired');

    const fresh = sessionCookie(await loginAs(email, 'ResetDone@123'));
    const deleted = await request(t.server).delete('/api/auth/account').set('Cookie', fresh);
    expect(deleted.status).toBe(200);
    expect(cookieLine(deleted, 'vm_at')).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect((await me(fresh)).status).toBe(401);
  });

  it('CORS allows credentials only for trusted origins', async () => {
    // Public SDK route: any origin, but no cookies.
    const untrusted = await request(t.server)
      .options('/api/sdk/vapid-public-key')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'GET');
    expect(untrusted.headers['access-control-allow-origin']).toBe('https://evil.example');
    expect(untrusted.headers['access-control-allow-credentials']).toBeUndefined();

    // Dashboard route from ALLOWED_ORIGINS: credentials allowed.
    const trusted = await request(t.server)
      .options('/api/auth/me')
      .set('Origin', 'http://allowed.test')
      .set('Access-Control-Request-Method', 'GET');
    expect(trusted.headers['access-control-allow-origin']).toBe('http://allowed.test');
    expect(trusted.headers['access-control-allow-credentials']).toBe('true');
  });
});
