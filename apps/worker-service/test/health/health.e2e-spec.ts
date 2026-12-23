import { RedisService } from '@vibe-message/redis';
import request from 'supertest';
import { DataSource } from 'typeorm';

import { HealthService } from '../../src/app/health/services/health.service';
import { createWorkerApp, type WorkerApp } from '../utils/worker-app';

describe('Worker health endpoint (e2e)', () => {
  let w: WorkerApp;

  beforeAll(async () => {
    w = await createWorkerApp();
  });

  afterAll(async () => {
    await w.close();
  });

  it('GET /health returns ok when database and Redis are healthy', async () => {
    const res = await request(w.app.getHttpServer()).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.checks.database.status).toBe('ok');
    expect(res.body.checks.redis.status).toBe('ok');
    expect(typeof res.body.uptime).toBe('number');
  });

  it('reports degraded when database or Redis checks fail', async () => {
    const health = w.app.get(HealthService);
    const ds = w.app.get(DataSource);
    const redis = w.app.get(RedisService);

    const qSpy = jest.spyOn(ds, 'query').mockRejectedValueOnce(new Error('db down'));
    const rSpy = jest
      .spyOn(redis, 'ping')
      .mockResolvedValueOnce({ ok: false, latencyMs: 5, error: 'redis down' });

    const report = await health.check();
    expect(report.status).toBe('degraded');
    expect(report.checks.database).toMatchObject({ status: 'error', message: 'db down' });
    expect(report.checks.redis).toMatchObject({ status: 'error', message: 'redis down' });

    qSpy.mockRestore();
    rSpy.mockRestore();

    const rThrow = jest.spyOn(redis, 'ping').mockRejectedValueOnce(new Error('ping threw'));
    const report2 = await health.check();
    expect(report2.status).toBe('degraded');
    expect(report2.checks.redis).toMatchObject({ status: 'error', message: 'ping threw' });
    rThrow.mockRestore();
  });
});
