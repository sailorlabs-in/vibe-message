import { generateAppId, generateSecretKey } from '@vibe-message/common';
import { App, CronJob, CronJobLog } from '@vibe-message/database';
import { HttpCronJobs } from '@vibe-message/queues';
import { createServer, type IncomingMessage, type Server } from 'http';
import type { AddressInfo } from 'net';

import { HttpCronSyncService } from '../../src/app/http-cron/services/http-cron-sync.service';
import {
  INTERNAL_APP_DESCRIPTION,
  INTERNAL_APP_NAME,
} from '../../src/app/notifications/constants/internal-app.constants';
import { createWorkerApp, QueueNames, vibeMock, type WorkerApp } from '../utils/worker-app';
import { createCronJob, createOwner } from '../utils/seed';

describe('HTTP cron processor (e2e)', () => {
  let w: WorkerApp;
  let server: Server;
  let baseUrl: string;
  const hits: Array<{
    method?: string;
    url?: string;
    headers: IncomingMessage['headers'];
    body: string;
  }> = [];

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        hits.push({ method: req.method, url: req.url, headers: req.headers, body });
        const status = req.url?.startsWith('/fail') ? 500 : 200;
        res.writeHead(status, { 'content-type': 'application/json' });
        if (req.url?.startsWith('/large')) {
          res.end('x'.repeat(3000));
        } else {
          res.end(JSON.stringify({ ok: status === 200 }));
        }
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    w = await createWorkerApp();
  });

  afterAll(async () => {
    await w.close();
    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    hits.length = 0;
  });

  const logsOf = (cronJobId: number) =>
    w.dataSource.getRepository(CronJobLog).find({ where: { cron_job_id: cronJobId } });

  it('calls the configured URL and writes a SUCCESS cron_job_logs row', async () => {
    const owner = await createOwner(w.dataSource);
    const job = await createCronJob(w.dataSource, owner, {
      url: `${baseUrl}/ping`,
      method: 'POST',
      body: JSON.stringify({ hello: 'worker' }),
    } as Partial<CronJob>);

    const outcome = await w.run(QueueNames.HTTP_CRON, HttpCronJobs.EXECUTE, {
      cronJobId: job.id,
      isManual: true,
    });

    expect(outcome.state).toBe('completed');
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ method: 'POST', url: '/ping', body: '{"hello":"worker"}' });
    expect(hits[0].headers['user-agent']).toContain('VibeMessage-CronBot');

    const logs = await logsOf(job.id);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ status_code: 200, status: 'SUCCESS', is_manual: true });

    const updated = await w.dataSource.getRepository(CronJob).findOneByOrFail({ id: job.id });
    expect(updated.last_status_code).toBe(200);
  });

  it('writes a FAILURE log when the endpoint answers 5xx', async () => {
    const owner = await createOwner(w.dataSource);
    const job = await createCronJob(w.dataSource, owner, {
      url: `${baseUrl}/fail`,
      retries: 0,
    } as Partial<CronJob>);

    const outcome = await w.run(
      QueueNames.HTTP_CRON,
      HttpCronJobs.EXECUTE,
      { cronJobId: job.id, isManual: true },
      { attempts: 1 }
    );

    expect(['completed', 'failed']).toContain(outcome.state);
    const logs = await logsOf(job.id);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ status_code: 500, status: 'FAILURE' });
  });

  it('skips paused jobs on scheduled ticks', async () => {
    const owner = await createOwner(w.dataSource);
    const job = await createCronJob(w.dataSource, owner, {
      url: `${baseUrl}/ping`,
      is_enabled: false,
    } as Partial<CronJob>);

    const outcome = await w.run(QueueNames.HTTP_CRON, HttpCronJobs.EXECUTE, { cronJobId: job.id });

    expect(outcome).toMatchObject({
      state: 'completed',
      result: { skipped: true, reason: 'PAUSED' },
    });
    expect(hits).toHaveLength(0);
    expect(await logsOf(job.id)).toHaveLength(0);
  });

  it('skips missing cron jobs cleanly', async () => {
    const outcome = await w.run(QueueNames.HTTP_CRON, HttpCronJobs.EXECUTE, { cronJobId: 999999 });
    expect(outcome).toMatchObject({
      state: 'completed',
      result: { skipped: true, reason: 'NOT_FOUND' },
    });
  });

  it('truncates large response bodies and handles network errors with retries', async () => {
    const owner = await createOwner(w.dataSource);
    const largeJob = await createCronJob(w.dataSource, owner, {
      url: `${baseUrl}/large`,
      retries: 0,
    } as Partial<CronJob>);
    await w.run(QueueNames.HTTP_CRON, HttpCronJobs.EXECUTE, {
      cronJobId: largeJob.id,
      isManual: true,
    });
    const largeLogs = await logsOf(largeJob.id);
    expect(largeLogs[0].response_body).toContain('... [truncated]');

    const badUrlJob = await createCronJob(w.dataSource, owner, {
      url: 'http://127.0.0.1:1/unreachable',
      retries: 1,
      timeout_seconds: 5,
    } as Partial<CronJob>);
    await w.run(QueueNames.HTTP_CRON, HttpCronJobs.EXECUTE, {
      cronJobId: badUrlJob.id,
      isManual: true,
    });
    const badLogs = await logsOf(badUrlJob.id);
    expect(badLogs[0]).toMatchObject({ status: 'FAILURE', status_code: 0 });
  });

  it('sends a failure alert notification when notify_on_failure is true and syncs enabled jobs', async () => {
    vibeMock.reset();
    const owner = await createOwner(w.dataSource);
    const appRepo = w.dataSource.getRepository(App);
    await appRepo.save(
      appRepo.create({
        user_id: owner.id,
        name: INTERNAL_APP_NAME,
        description: INTERNAL_APP_DESCRIPTION,
        public_app_id: generateAppId(),
        public_key: generateSecretKey(),
        secret_key: generateSecretKey(),
      } as Partial<App>)
    );

    const job = await createCronJob(w.dataSource, owner, {
      url: `${baseUrl}/fail`,
      retries: 0,
      notify_on_failure: true,
    } as Partial<CronJob>);

    await w.run(QueueNames.HTTP_CRON, HttpCronJobs.EXECUTE, {
      cronJobId: job.id,
      isManual: true,
    });
    expect(vibeMock.sent).toHaveLength(1);
    expect(vibeMock.sent[0].externalUsers).toEqual([owner.email]);
    expect(vibeMock.sent[0].urgency).toBe('high');
    expect(vibeMock.sent[0].notificationData.click_action).toMatch(/^\/cron-jobs\?logs=\d+$/);

    const sync = w.app.get(HttpCronSyncService);
    await expect(sync.syncActiveCronJobs()).resolves.toBeUndefined();
  });
});
