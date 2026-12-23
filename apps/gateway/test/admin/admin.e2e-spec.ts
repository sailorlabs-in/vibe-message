import request from 'supertest';
import { createTestApp, type TestApp } from '../utils/test-app';
import { superAdmin } from '../utils/users';
import { pw } from '../utils/crypto';
import { sessionCookie } from '../utils/http';

describe('Admin Management APIs (E2E)', () => {
  let t: TestApp;
  let superAdminToken: string;
  let testUserId: number;
  let testUserCookie: string;

  beforeAll(async () => {
    t = await createTestApp();

    const loginRes = await request(t.server)
      .post('/api/auth/login')
      .send({
        email: superAdmin().email,
        password: pw(superAdmin().password),
      });
    superAdminToken = sessionCookie(loginRes);

    // Create a user to manage
    const random = Math.floor(Math.random() * 100000);
    const regRes = await request(t.server)
      .post('/api/auth/signup')
      .send({
        name: `Manageable User ${random}`,
        email: `managed_${random}@example.com`,
        password: pw('Password@123'),
      });
    testUserId = regRes.body.data.user.id;
    testUserCookie = sessionCookie(regRes);
  });

  afterAll(async () => {
    await t.close();
  });

  it('GET /api/admin/users - should return list of registered users for Super Admin', async () => {
    const res = await request(t.server).get('/api/admin/users').set('Cookie', superAdminToken);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.some((u: any) => u.id === testUserId)).toBe(true);
  });

  it('GET /api/admin/notifications - should return decrypted system alerts for admin', async () => {
    const res = await request(t.server)
      .get('/api/admin/notifications')
      .set('Cookie', superAdminToken);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('PATCH /api/admin/users/:id/status - should approve pending user', async () => {
    const res = await request(t.server)
      .patch(`/api/admin/users/${testUserId}/status`)
      .set('Cookie', superAdminToken)
      .send({ status: 'APPROVED' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('APPROVED');
  });

  it('PATCH /api/admin/users/:id/app-limit - should update user app limit', async () => {
    const res = await request(t.server)
      .patch(`/api/admin/users/${testUserId}/app-limit`)
      .set('Cookie', superAdminToken)
      .send({ appLimit: 10 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.app_limit).toBe(10);
  });

  it('PATCH /api/admin/users/:id/cron-job-limit - should update user cron job limit', async () => {
    const res = await request(t.server)
      .patch(`/api/admin/users/${testUserId}/cron-job-limit`)
      .set('Cookie', superAdminToken)
      .send({ cronJobLimit: 15 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.cron_job_limit).toBe(15);
  });

  it('POST /api/admin/users/:id/warn - should issue an administrative warning', async () => {
    const res = await request(t.server)
      .post(`/api/admin/users/${testUserId}/warn`)
      .set('Cookie', superAdminToken)
      .send({ message: 'E2E Test warning from SuperAdmin' });

    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    expect(res.body.data.message).toBe('E2E Test warning from SuperAdmin');
  });

  it('POST /api/admin/users/:id/enterprise-key - should generate enterprise license key', async () => {
    const res = await request(t.server)
      .post(`/api/admin/users/${testUserId}/enterprise-key`)
      .set('Cookie', superAdminToken);

    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    expect(res.body.data.enterprise_key).toBeDefined();
  });

  it('DELETE /api/admin/users/:id/enterprise-key - should revoke enterprise license key', async () => {
    const res = await request(t.server)
      .delete(`/api/admin/users/${testUserId}/enterprise-key`)
      .set('Cookie', superAdminToken);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.enterprise_key).toBeNull();
  });

  it('GET /api/admin/users?status=APPROVED - filters by status and rejects non-super-admin', async () => {
    const filtered = await request(t.server)
      .get('/api/admin/users?status=APPROVED')
      .set('Cookie', superAdminToken);
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.every((u: any) => u.status === 'APPROVED')).toBe(true);

    const email = `nonadmin_${Date.now()}@example.com`;
    const reg = await request(t.server)
      .post('/api/auth/signup')
      .send({ name: 'Normal Admin', email, password: pw('Password@123') });
    const forbidden = await request(t.server)
      .get('/api/admin/users')
      .set('Cookie', sessionCookie(reg));
    expect(forbidden.status).toBe(403);
  });

  it('manages role, retention permission, ban, global device wipe and user deletion', async () => {
    const promote = await request(t.server)
      .patch(`/api/admin/users/${testUserId}/role`)
      .set('Cookie', superAdminToken)
      .send({ role: 'SUPER_ADMIN' });
    expect(promote.status).toBe(200);
    expect(promote.body.data.role).toBe('SUPER_ADMIN');

    const demote = await request(t.server)
      .patch(`/api/admin/users/${testUserId}/role`)
      .set('Cookie', superAdminToken)
      .send({ role: 'ADMIN' });
    expect(demote.status).toBe(200);
    expect(demote.body.data.role).toBe('ADMIN');

    const ret = await request(t.server)
      .patch(`/api/admin/users/${testUserId}/retention-permission`)
      .set('Cookie', superAdminToken)
      .send({ canManageRetention: true });
    expect(ret.status).toBe(200);
    expect(ret.body.data.can_manage_retention).toBe(true);

    const ban = await request(t.server)
      .patch(`/api/admin/users/${testUserId}/status`)
      .set('Cookie', superAdminToken)
      .send({ status: 'BANNED' });
    expect(ban.status).toBe(200);
    expect(ban.body.data.status).toBe('BANNED');
    // A ban ends the user's sessions at once.
    const bannedMe = await request(t.server).get('/api/auth/me').set('Cookie', testUserCookie);
    expect(bannedMe.status).toBe(401);
    expect(bannedMe.body.errorCode).toBe('auth.session-expired');

    const missing = await request(t.server)
      .patch('/api/admin/users/999999/status')
      .set('Cookie', superAdminToken)
      .send({ status: 'APPROVED' });
    expect(missing.status).toBe(404);

    const wipe = await request(t.server)
      .delete('/api/admin/devices')
      .set('Cookie', superAdminToken);
    expect(wipe.status).toBe(200);

    const del = await request(t.server)
      .delete(`/api/admin/users/${testUserId}`)
      .set('Cookie', superAdminToken);
    expect(del.status).toBe(200);
    expect(del.body.data.deletedAppsCount).toBe(0);
  });
});
