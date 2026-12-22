import request from 'supertest';
import { createTestApp, type TestApp } from '../utils/test-app';
import { superAdmin } from '../utils/users';

describe('App Management APIs (E2E)', () => {
  let t: TestApp;
  let token: string;
  let createdAppId: string;

  beforeAll(async () => {
    t = await createTestApp();

    const loginRes = await request(t.server).post('/api/auth/login').send({
      email: superAdmin().email,
      password: superAdmin().password,
    });
    token = loginRes.body.data.token;
  });

  afterAll(async () => {
    await t.close();
  });

  it('POST /api/apps - should create a new application', async () => {
    const res = await request(t.server)
      .post('/api/apps')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'E2E Test Mobile App',
        description: 'Test application for automated verification',
      });

    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    expect(res.body.data.public_app_id).toBeDefined();
    expect(res.body.data.public_key).toBeDefined();
    expect(res.body.data.secret_key).toBeDefined();

    createdAppId = res.body.data.public_app_id;
  });

  it('GET /api/apps - should list all apps owned by user', async () => {
    const res = await request(t.server).get('/api/apps').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.some((a: any) => a.public_app_id === createdAppId)).toBe(true);
  });

  it('GET /api/apps/:id - should get single app details', async () => {
    const res = await request(t.server)
      .get(`/api/apps/${createdAppId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.public_app_id).toBe(createdAppId);
    expect(res.body.data.name).toBe('E2E Test Mobile App');
  });

  it('PATCH /api/apps/:id - should update app details', async () => {
    const res = await request(t.server)
      .patch(`/api/apps/${createdAppId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Updated E2E Mobile App',
        description: 'Updated description',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.name).toBe('Updated E2E Mobile App');
  });

  it('POST /api/apps/:id/rotate-secret - should rotate credentials', async () => {
    const res = await request(t.server)
      .post(`/api/apps/${createdAppId}/rotate-secret`)
      .set('Authorization', `Bearer ${token}`);

    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    expect(res.body.data.secret_key).toBeDefined();
  });

  it('POST /api/apps/:id/members - should add a member to app', async () => {
    const randomSuffix = Math.floor(Math.random() * 100000);
    const memberEmail = `member_${randomSuffix}@example.com`;

    // Sign up a user first
    await request(t.server)
      .post('/api/auth/signup')
      .send({
        name: `Member ${randomSuffix}`,
        email: memberEmail,
        password: 'Password@123',
      });

    const res = await request(t.server)
      .post(`/api/apps/${createdAppId}/members`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        email: memberEmail,
        role: 'moderator',
      });

    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
  });

  it('GET /api/apps/:id/members - should list members', async () => {
    const res = await request(t.server)
      .get(`/api/apps/${createdAppId}/members`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('DELETE /api/apps/:id - should delete app', async () => {
    const res = await request(t.server)
      .delete(`/api/apps/${createdAppId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});
