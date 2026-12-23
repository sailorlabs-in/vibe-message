import { getQueueToken } from '@nestjs/bullmq';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { QueueNames, type QueueName } from '@vibe-message/queues';
import { RedisService } from '@vibe-message/redis';
import type { Job, Queue } from 'bullmq';
import type { Server } from 'http';
import { DataSource } from 'typeorm';

import { AppModule } from '../../src/app/app.module';
import { CryptoService } from '../../src/app/crypto/services/crypto.service';
import { PushService } from '../../src/app/push/services/push.service';
import { InternalNotificationService } from '../../src/app/system/services/internal-notification.service';
import { UsersService } from '../../src/app/users/services/users.service';
import { configureApp } from '../../src/setup-app';

import { setPasswordPublicKey } from './crypto';
// Shared e2e stubs (jest maps 'vibe-message' / 'web-push' / 'nodemailer' to them);
// tools/ is not an Nx project.
// eslint-disable-next-line @nx/enforce-module-boundaries
import { vibeMock } from '../../../../tools/e2e/mocks/vibe-message';
// eslint-disable-next-line @nx/enforce-module-boundaries
import { webPushMock } from '../../../../tools/e2e/mocks/web-push';

export interface TestAppOptions {
  /** Keep the real throttler storage (default: every request is allowed). */
  realThrottler?: boolean;
  /** Extra provider overrides. */
  configure?: (builder: TestingModuleBuilder) => TestingModuleBuilder;
}

export interface TestApp {
  app: NestExpressApplication;
  server: Server;
  dataSource: DataSource;
  redis: RedisService;
  queue(name: QueueName): Queue;
  /** Jobs of a queue, newest first, optionally filtered by job name. */
  jobs(name: QueueName, jobName?: string): Promise<Job[]>;
  close(): Promise<void>;
}

/** Throttler storage that never blocks, so suites can call rate-limited routes freely. */
const unlimitedThrottlerStorage = {
  increment: async () => ({
    totalHits: 1,
    timeToExpire: 60,
    isBlocked: false,
    timeToBlockExpire: 0,
  }),
};

/**
 * Boots the whole gateway (AppModule plus the same HTTP pipeline as main.ts,
 * through configureApp) on a random port, against the e2e database and Redis
 * DB, then runs the boot-time seeding main.ts runs.
 */
export async function createTestApp(options: TestAppOptions = {}): Promise<TestApp> {
  let builder = Test.createTestingModule({ imports: [AppModule] });
  if (!options.realThrottler) {
    builder = builder.overrideProvider(ThrottlerStorage).useValue(unlimitedThrottlerStorage);
  }
  if (options.configure) {
    builder = options.configure(builder);
  }

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    logger: process.env.E2E_APP_LOGS === 'true' ? undefined : false,
  });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  // Same boot-time seeding as main.ts: super admin, internal app, encryption.
  await app.get(UsersService).ensureSuperAdminCreated();
  await app.get(InternalNotificationService).getOrCreateInternalApp();
  await app.get(PushService).ensureNotificationsEncrypted();
  // Lets pw() encrypt passwords the way the dashboard does.
  setPasswordPublicKey(app.get(CryptoService).publicKey);

  const queues = new Map<QueueName, Queue>();
  const queue = (name: QueueName): Queue => {
    if (!queues.has(name)) {
      queues.set(name, app.get<Queue>(getQueueToken(name), { strict: false }));
    }
    return queues.get(name) as Queue;
  };

  vibeMock.reset();
  webPushMock.reset();

  return {
    app,
    server: app.getHttpServer() as Server,
    dataSource: app.get(DataSource),
    redis: app.get(RedisService, { strict: false }),
    queue,
    async jobs(name, jobName) {
      const all = await queue(name).getJobs([
        'waiting',
        'delayed',
        'active',
        'completed',
        'failed',
        'prioritized',
      ]);
      return all
        .filter((job) => !jobName || job.name === jobName)
        .sort((a, b) => b.timestamp - a.timestamp);
    },
    close: () => closeApp(app),
  };
}

export async function closeApp(app?: INestApplication): Promise<void> {
  if (app) {
    await app.close();
  }
}

export { QueueNames, vibeMock, webPushMock };
