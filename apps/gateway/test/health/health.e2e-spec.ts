import request from 'supertest';
import { createTestApp, type TestApp } from '../utils/test-app';

describe('Health APIs (E2E)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it('GET /api/health - should return status ok with database, redis, and queue diagnostic checks', async () => {
    const res = await request(t.server).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.checks.database.status).toBe('ok');
    expect(res.body.data.checks.redis.status).toBe('ok');
    expect(res.body.data.checks.queues.status).toBe('ok');
    expect(res.body.data.timestamp).toBeDefined();
  });
});
