import request from 'supertest';
import { createTestApp, type TestApp } from '../utils/test-app';
import { superAdmin } from '../utils/users';
import { decryptPayload, SYSTEM_ENCRYPTION_KEY } from '@vibe-message/common';
import { pw } from '../utils/crypto';
import { sessionCookie } from '../utils/http';

describe('System APIs (E2E)', () => {
  let t: TestApp;
  let superAdminToken: string;

  beforeAll(async () => {
    t = await createTestApp();

    const loginRes = await request(t.server)
      .post('/api/auth/login')
      .send({
        email: superAdmin().email,
        password: pw(superAdmin().password),
      });
    superAdminToken = sessionCookie(loginRes);
  });

  afterAll(async () => {
    await t.close();
  });

  it('GET /api/system/public-settings - should return encrypted payload that decrypts correctly', async () => {
    const res = await request(t.server).get('/api/system/public-settings');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.data).toBe('string');
    expect(res.body.data.startsWith('U2FsdGVkX1')).toBe(true);

    const decrypted = decryptPayload(res.body.data, SYSTEM_ENCRYPTION_KEY);
    expect(decrypted).toBeDefined();
    expect(typeof decrypted.hide_forgot_password).toBe('boolean');
  });

  it('GET /api/system/settings - should return full system settings for Super Admin', async () => {
    const res = await request(t.server).get('/api/system/settings').set('Cookie', superAdminToken);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.default_retention_days).toBeDefined();
  });

  it('PUT /api/system/settings - should update global system settings', async () => {
    const res = await request(t.server)
      .put('/api/system/settings')
      .set('Cookie', superAdminToken)
      .send({
        default_retention_days: 30,
        hide_forgot_password: true,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.default_retention_days).toBe(30);
  });

  it('GET /api/system/settings - rejects non-super-admin users with 403', async () => {
    const email = `sysuser_${Date.now()}@example.com`;
    const reg = await request(t.server)
      .post('/api/auth/signup')
      .send({ name: 'Regular User', email, password: pw('Password@123') });
    const res = await request(t.server)
      .get('/api/system/settings')
      .set('Cookie', sessionCookie(reg));
    expect(res.status).toBe(403);
  });
});
