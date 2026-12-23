import request from 'supertest';
import { createTestApp, type TestApp } from '../utils/test-app';
import { superAdmin } from '../utils/users';
import { sessionCookie } from '../utils/http';
import { pw } from '../utils/crypto';

describe('User & Enterprise License APIs (E2E)', () => {
  let t: TestApp;
  let token: string;
  let userId: number;
  let enterpriseKey: string;

  beforeAll(async () => {
    t = await createTestApp();

    const loginRes = await request(t.server)
      .post('/api/auth/login')
      .send({
        email: superAdmin().email,
        password: pw(superAdmin().password),
      });
    token = sessionCookie(loginRes);
    userId = loginRes.body.data.user.id;
  });

  afterAll(async () => {
    await t.close();
  });

  it('GET /api/user/verify-license - should return invalid for missing licenseKey', async () => {
    const res = await request(t.server).get('/api/user/verify-license');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.valid).toBe(false);
  });

  it('GET /api/user/verify-license - should return invalid for non-existent license key', async () => {
    const res = await request(t.server).get(
      '/api/user/verify-license?licenseKey=non_existent_key_123'
    );
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.valid).toBe(false);
  });

  it('POST /api/user/enterprise-key/request - should request an enterprise license key', async () => {
    const res = await request(t.server)
      .post('/api/user/enterprise-key/request')
      .set('Cookie', token);

    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    expect(res.body.data.enterprise_key_requested).toBe(true);
  });

  it('Admin generates enterprise key and user verifies it', async () => {
    // Generate key for user via admin endpoint
    const genRes = await request(t.server)
      .post(`/api/admin/users/${userId}/enterprise-key`)
      .set('Cookie', token);

    expect([200, 201]).toContain(genRes.status);
    expect(genRes.body.success).toBe(true);
    expect(genRes.body.data.enterprise_key).toBeDefined();

    enterpriseKey = genRes.body.data.enterprise_key;

    // Verify license
    const verifyRes = await request(t.server).get(
      `/api/user/verify-license?licenseKey=${enterpriseKey}`
    );
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.success).toBe(true);
    expect(verifyRes.body.data.valid).toBe(true);
    expect(verifyRes.body.data.ownerEmail).toBe(superAdmin().email);
  });

  it('POST /api/user/enterprise-key/shuffle - should regenerate enterprise key', async () => {
    const res = await request(t.server)
      .post('/api/user/enterprise-key/shuffle')
      .set('Cookie', token);

    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    expect(res.body.data.enterprise_key).toBeDefined();
    expect(res.body.data.enterprise_key).not.toBe(enterpriseKey);
  });
});
