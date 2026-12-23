import { RedisService } from '@vibe-message/redis';
import request from 'supertest';
import { createTestApp, type TestApp } from '../utils/test-app';
import { superAdmin } from '../utils/users';
import { pw } from '../utils/crypto';
import { sessionCookie } from '../utils/http';

describe('Auth APIs (E2E)', () => {
  let t: TestApp;
  let superAdminToken: string;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it('POST /api/auth/login - should fail with wrong credentials and wrong password', async () => {
    const res = await request(t.server)
      .post('/api/auth/login')
      .send({ email: 'nonexistent@example.com', password: pw('wrongpassword') });
    expect(res.status).toBe(401);

    const res2 = await request(t.server)
      .post('/api/auth/login')
      .send({ email: superAdmin().email, password: pw('wrongpassword') });
    expect(res2.status).toBe(401);
  });

  it('POST /api/auth/login - should return 400 validation error for invalid payload', async () => {
    const res = await request(t.server).post('/api/auth/login').send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('POST /api/auth/login - should successfully log in Super Admin', async () => {
    const res = await request(t.server)
      .post('/api/auth/login')
      .send({
        email: superAdmin().email,
        password: pw(superAdmin().password),
      });

    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    expect(sessionCookie(res)).toMatch(/^vm_at=.+; vm_rt=.+$/);
    expect(res.body.data.token).toBeUndefined();
    expect(res.body.data.user.role).toBe('SUPER_ADMIN');

    superAdminToken = sessionCookie(res);
  });

  it('GET /api/auth/me - should fail without the session cookie or with a bad one', async () => {
    const res = await request(t.server).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.errorCode).toBe('auth.token-missing');

    // Bearer tokens are no longer accepted.
    const res2 = await request(t.server)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(res2.status).toBe(401);
    expect(res2.body.errorCode).toBe('auth.token-missing');

    // Unsigned or tampered cookies are ignored.
    const res3 = await request(t.server).get('/api/auth/me').set('Cookie', 'vm_at=s:abc.def');
    expect(res3.body.errorCode).toBe('auth.token-missing');
  });

  it('GET /api/auth/me - should return profile for authenticated user', async () => {
    const res = await request(t.server).get('/api/auth/me').set('Cookie', superAdminToken);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.email).toBe(superAdmin().email);
  });

  it('POST /api/auth/signup - should create a new user with PENDING status and reject duplicate email', async () => {
    const randomSuffix = Math.floor(Math.random() * 100000);
    const email = `tester_${randomSuffix}@example.com`;
    const res = await request(t.server)
      .post('/api/auth/signup')
      .send({
        name: `Test User ${randomSuffix}`,
        email,
        password: pw('Password@123'),
      });

    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.status).toBe('PENDING');

    const dup = await request(t.server)
      .post('/api/auth/signup')
      .send({ name: 'Dup', email, password: pw('Password@123') });
    expect(dup.status).toBe(409);
  });

  it('PATCH /api/auth/profile - should update profile name', async () => {
    const res = await request(t.server)
      .patch('/api/auth/profile')
      .set('Cookie', superAdminToken)
      .send({
        name: 'Super Administrator Updated',
        email: superAdmin().email,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.name).toBe('Super Administrator Updated');
  });

  it('POST /api/auth/forgot-password & reset-password - full flow + error cases', async () => {
    const unknown = await request(t.server)
      .post('/api/auth/forgot-password')
      .send({ email: 'nobody-here@example.com' });
    expect([200, 201]).toContain(unknown.status);

    const res = await request(t.server)
      .post('/api/auth/forgot-password')
      .send({ email: superAdmin().email });
    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);

    const badReset = await request(t.server)
      .post('/api/auth/reset-password')
      .send({ token: 'nonexistent-token', newPassword: pw('NewPassword@123') });
    expect(badReset.status).toBe(400);

    // Create dedicated user for password change, reset, verify & delete
    const email = `flow_${Date.now()}@example.com`;
    const signup = await request(t.server)
      .post('/api/auth/signup')
      .send({ name: 'Flow User', email, password: pw('Password@123') });
    const userId = signup.body.data.user.id;
    const userToken = sessionCookie(signup);

    // Resend verification while pending
    const resendOk = await request(t.server).post('/api/auth/resend-verification').send({ email });
    expect([200, 201]).toContain(resendOk.status);

    const resendMissing = await request(t.server)
      .post('/api/auth/resend-verification')
      .send({ email: 'missing-verify@example.com' });
    expect(resendMissing.status).toBe(404);

    // Invalid verification token
    const badVerify = await request(t.server)
      .post('/api/auth/verify-email')
      .send({ token: 'bad-verify-token' });
    expect(badVerify.status).toBe(400);

    // Valid verification token in Redis approves user
    const redis = t.app.get(RedisService);
    await redis.client.set('email_verify:e2e-verify-tok', String(userId), 'EX', 60);
    const verifyOk = await request(t.server)
      .post('/api/auth/verify-email')
      .send({ token: 'e2e-verify-tok' });
    expect([200, 201]).toContain(verifyOk.status);
    expect(verifyOk.body.data.status).toBe('APPROVED');

    // Already verified resend fails
    const resendAgain = await request(t.server)
      .post('/api/auth/resend-verification')
      .send({ email });
    expect(resendAgain.status).toBe(400);

    // Change password: wrong old fails, valid old succeeds
    const wrongOld = await request(t.server)
      .patch('/api/auth/change-password')
      .set('Cookie', userToken)
      .send({ oldPassword: pw('WrongPassword@1'), newPassword: pw('Changed@123') });
    expect(wrongOld.status).toBe(400);

    const changeOk = await request(t.server)
      .patch('/api/auth/change-password')
      .set('Cookie', userToken)
      .send({ oldPassword: pw('Password@123'), newPassword: pw('Changed@123') });
    expect(changeOk.status).toBe(200);

    // Valid reset token updates password and invalidates token
    await redis.client.set('pwd_reset:e2e-reset-tok', String(userId), 'EX', 60);
    const resetOk = await request(t.server)
      .post('/api/auth/reset-password')
      .send({ token: 'e2e-reset-tok', newPassword: pw('ResetDone@123') });
    expect([200, 201]).toContain(resetOk.status);

    const resetReuse = await request(t.server)
      .post('/api/auth/reset-password')
      .send({ token: 'e2e-reset-tok', newPassword: pw('ResetAgain@123') });
    expect(resetReuse.status).toBe(400);

    const loginNew = await request(t.server)
      .post('/api/auth/login')
      .send({ email, password: pw('ResetDone@123') });
    expect([200, 201]).toContain(loginNew.status);

    // Delete own account succeeds for normal user, blocked for super admin
    const delOk = await request(t.server)
      .delete('/api/auth/account')
      .set('Cookie', sessionCookie(loginNew));
    expect(delOk.status).toBe(200);

    const delSuper = await request(t.server)
      .delete('/api/auth/account')
      .set('Cookie', superAdminToken);
    expect([400, 403]).toContain(delSuper.status);
  });

  it('POST /api/auth/verify-email - does not un-ban a BANNED user', async () => {
    const email = `bannedverify_${Date.now()}@example.com`;
    const signup = await request(t.server)
      .post('/api/auth/signup')
      .send({ name: 'Banned Verify', email, password: pw('Password@123') });
    const userId = signup.body.data.user.id;

    await request(t.server)
      .patch(`/api/admin/users/${userId}/status`)
      .set('Cookie', superAdminToken)
      .send({ status: 'BANNED' });

    const redis = t.app.get(RedisService);
    await redis.client.set('email_verify:banned-tok', String(userId), 'EX', 60);
    const verifyRes = await request(t.server)
      .post('/api/auth/verify-email')
      .send({ token: 'banned-tok' });
    expect([200, 201]).toContain(verifyRes.status);
    expect(verifyRes.body.data.status).toBe('BANNED');
  });
});
