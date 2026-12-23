import { getQueueToken } from '@nestjs/bullmq';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { QueueNames, type QueueName } from '@vibe-message/queues';
import { type JobsOptions, type Job, type Queue, QueueEvents } from 'bullmq';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';

import { AppModule } from '../../src/app/app.module';
// Shared e2e stubs (jest maps 'vibe-message' / 'web-push' / 'nodemailer' to them);
// tools/ is not an Nx project.
// eslint-disable-next-line @nx/enforce-module-boundaries
import { vibeMock } from '../../../../tools/e2e/mocks/vibe-message';
// eslint-disable-next-line @nx/enforce-module-boundaries
import { webPushMock } from '../../../../tools/e2e/mocks/web-push';
// eslint-disable-next-line @nx/enforce-module-boundaries
import { mailMock } from '../../../../tools/e2e/mocks/nodemailer';

/** Template paths the mailer asked for, newest last. */
export const templateMock = { requested: [] as string[] };

// Hoisted above the imports. The mailer resolves templates next to the bundled
// main.js (dist/assets/templates); from source that path does not exist, so
// renders are redirected to src/assets/templates (the requested path is kept).
jest.mock('ejs', () => {
  const actual = jest.requireActual('ejs');
  const nodePath = jest.requireActual('path');
  const templatesDir = nodePath.join(__dirname, '../../src/assets/templates');
  return {
    ...actual,
    renderFile: (path: string, data: object) => {
      // Lazy: this module may still be loading when the factory first runs.

      require('./worker-app').templateMock.requested.push(path);
      return actual.renderFile(nodePath.join(templatesDir, nodePath.basename(path)), data);
    },
  };
});

export interface JobOutcome<R = any> {
  job: Job;
  state: 'completed' | 'failed';
  result?: R;
  failedReason?: string;
}

export interface WorkerApp {
  app: INestApplication;
  dataSource: DataSource;
  queue(name: QueueName): Queue;
  /**
   * Adds a job to a real queue and waits until the worker has finished it.
   * Failed jobs resolve with state "failed" instead of rejecting. Pass
   * `{ attempts: 1 }` to skip the queue's retry backoff on failures.
   */
  run<R = any>(
    name: QueueName,
    jobName: string,
    data?: unknown,
    opts?: JobsOptions
  ): Promise<JobOutcome<R>>;
  close(): Promise<void>;
}

const JOB_TIMEOUT_MS = 15000;

function redisConnection(config: ConfigService) {
  return {
    host: config.get<string>('redis.host'),
    port: config.get<number>('redis.port'),
    username: config.get<string>('redis.username') || undefined,
    password: config.get<string>('redis.password') || undefined,
    db: config.get<number>('redis.db'),
  };
}

/** Drops jobs left in the shared queues by gateway suites of the same run. */
async function flushQueues(config: ConfigService): Promise<void> {
  const connection = redisConnection(config);
  if (!connection.db) {
    throw new Error('Refusing to flush Redis DB 0 from the e2e tests');
  }
  const redis = new Redis({ ...connection, lazyConnect: true });
  try {
    await redis.connect();
    await redis.flushdb();
  } finally {
    redis.disconnect();
  }
}

/**
 * Boots the whole worker service (AppModule) against the e2e database and
 * Redis DB. `app.init()` starts the BullMQ workers, so jobs added to the
 * queues are processed in this process.
 */
export async function createWorkerApp(): Promise<WorkerApp> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  await flushQueues(moduleRef.get(ConfigService));
  const app = moduleRef.createNestApplication({
    logger: process.env.E2E_APP_LOGS === 'true' ? undefined : false,
  });
  await app.init();

  const connection = redisConnection(app.get(ConfigService));
  const queues = new Map<QueueName, Queue>();
  const queue = (name: QueueName): Queue => {
    if (!queues.has(name)) {
      queues.set(name, app.get<Queue>(getQueueToken(name), { strict: false }));
    }
    return queues.get(name) as Queue;
  };
  const events = new Map<QueueName, QueueEvents>();
  const queueEvents = async (name: QueueName): Promise<QueueEvents> => {
    let listener = events.get(name);
    if (!listener) {
      listener = new QueueEvents(name, { connection });
      events.set(name, listener);
      await listener.waitUntilReady();
    }
    return listener;
  };

  mailMock.reset();
  webPushMock.reset();
  vibeMock.reset();
  templateMock.requested.length = 0;

  return {
    app,
    dataSource: app.get(DataSource),
    queue,
    async run(name, jobName, data = {}, opts) {
      const listener = await queueEvents(name);
      const job = await queue(name).add(jobName, data, opts);
      try {
        const result = await job.waitUntilFinished(listener, JOB_TIMEOUT_MS);
        return { job, state: 'completed', result };
      } catch (error) {
        if ((await job.getState()) !== 'failed') {
          throw error;
        }
        const failed = await queue(name).getJob(job.id as string);
        return {
          job,
          state: 'failed',
          failedReason: failed?.failedReason ?? (error as Error).message,
        };
      }
    },
    async close() {
      for (const listener of events.values()) {
        await listener.close();
      }
      await app.close();
    },
  };
}

export { mailMock, QueueNames, vibeMock, webPushMock };
