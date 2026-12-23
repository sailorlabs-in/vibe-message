import request from 'supertest';
import { createTestApp, type TestApp } from '../utils/test-app';
import { superAdmin } from '../utils/users';

describe('HTTP Cron Jobs APIs (E2E)', () => {
  let t: TestApp;
  let token: string;
  let cronJobId: number;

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

  it('POST /api/cron-jobs - should create a new HTTP cron job', async () => {
    const res = await request(t.server)
      .post('/api/cron-jobs')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Daily Ping Job',
        url: 'https://httpbin.org/get',
        method: 'GET',
        schedule: '0 0 * * *',
        is_enabled: true,
      });

    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    expect(res.body.data.id).toBeDefined();

    cronJobId = res.body.data.id;
  });

  it('GET /api/cron-jobs - should list cron jobs', async () => {
    const res = await request(t.server)
      .get('/api/cron-jobs')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.some((j: any) => j.id === cronJobId)).toBe(true);
  });

  it('GET /api/cron-jobs/:id - should get single cron job', async () => {
    const res = await request(t.server)
      .get(`/api/cron-jobs/${cronJobId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.title).toBe('Daily Ping Job');
  });

  it('PATCH /api/cron-jobs/:id - should update cron job', async () => {
    const res = await request(t.server)
      .patch(`/api/cron-jobs/${cronJobId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Updated Ping Job',
        is_enabled: false,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.title).toBe('Updated Ping Job');
    expect(res.body.data.is_enabled).toBe(false);
  });

  it('PATCH /api/cron-jobs/:id/toggle - should toggle cron job state', async () => {
    const res = await request(t.server)
      .patch(`/api/cron-jobs/${cronJobId}/toggle`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.is_enabled).toBe(true);
  });

  it('GET /api/cron-jobs/:id/logs - should get execution logs', async () => {
    const res = await request(t.server)
      .get(`/api/cron-jobs/${cronJobId}/logs`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('DELETE /api/cron-jobs/:id - should delete cron job', async () => {
    const res = await request(t.server)
      .delete(`/api/cron-jobs/${cronJobId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('validates input, enforces limits, triggers run-now and handles missing jobs', async () => {
    const badUrl = await request(t.server)
      .post('/api/cron-jobs')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Bad', url: 'ftp://example.com', schedule: '0 0 * * *' });
    expect(badUrl.status).toBe(400);

    const badSchedule = await request(t.server)
      .post('/api/cron-jobs')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Bad', url: 'https://example.com', schedule: 'not cron' });
    expect(badSchedule.status).toBe(400);

    const garbageSchedule = await request(t.server)
      .post('/api/cron-jobs')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Garbage', url: 'https://example.com', schedule: 'foo bar baz qux quux' });
    expect(garbageSchedule.status).toBe(400);

    const outOfRange = await request(t.server)
      .post('/api/cron-jobs')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Range', url: 'https://example.com', schedule: '99 * * * *' });
    expect(outOfRange.status).toBe(400);

    const emptyTitle = await request(t.server)
      .post('/api/cron-jobs')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: '   ', url: 'https://example.com', schedule: '0 0 * * *' });
    expect(emptyTitle.status).toBe(400);

    const notFound = await request(t.server)
      .get('/api/cron-jobs/999999')
      .set('Authorization', `Bearer ${token}`);
    expect(notFound.status).toBe(404);

    // Create a user with cron_job_limit = 1
    const email = `cronlimit_${Date.now()}@example.com`;
    const reg = await request(t.server)
      .post('/api/auth/signup')
      .send({ name: 'Cron User', email, password: 'Password@123' });
    const uid = reg.body.data.user.id;
    await request(t.server)
      .patch(`/api/admin/users/${uid}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'APPROVED' });
    await request(t.server)
      .patch(`/api/admin/users/${uid}/cron-job-limit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ cronJobLimit: 1 });
    const login = await request(t.server)
      .post('/api/auth/login')
      .send({ email, password: 'Password@123' });
    const userToken = login.body.data.token;

    const first = await request(t.server)
      .post('/api/cron-jobs')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'User Job',
        url: 'https://example.com/hook',
        method: 'POST',
        schedule: '*/15 * * * *',
        timezone: 'UTC',
        headers: { 'X-Test': '1' },
        body: '{}',
        timeout_seconds: 999,
        retries: 99,
        notify_on_failure: false,
      });
    expect([200, 201]).toContain(first.status);
    expect(first.body.data.timeout_seconds).toBe(120);
    expect(first.body.data.retries).toBe(3);

    const second = await request(t.server)
      .post('/api/cron-jobs')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ title: 'Over limit', url: 'https://example.com', schedule: '0 * * * *' });
    expect([400, 403]).toContain(second.status);

    const run = await request(t.server)
      .post(`/api/cron-jobs/${first.body.data.id}/run`)
      .set('Authorization', `Bearer ${userToken}`);
    expect([200, 201]).toContain(run.status);

    const upd = await request(t.server)
      .patch(`/api/cron-jobs/${first.body.data.id}`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        url: 'https://example.com/updated',
        method: 'PUT',
        schedule: '0 1 * * *',
        timezone: 'Asia/Kolkata',
        headers: { 'X-Updated': '2' },
        body: '{"a":1}',
        timeout_seconds: 2,
        retries: -1,
        notify_on_failure: true,
        is_enabled: false,
      });
    expect(upd.status).toBe(200);
    expect(upd.body.data.timeout_seconds).toBe(5);
    expect(upd.body.data.retries).toBe(0);

    const badUpdTitle = await request(t.server)
      .patch(`/api/cron-jobs/${first.body.data.id}`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ title: '  ' });
    expect(badUpdTitle.status).toBe(400);

    const del = await request(t.server)
      .delete(`/api/cron-jobs/${first.body.data.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(del.status).toBe(200);
  });
});
