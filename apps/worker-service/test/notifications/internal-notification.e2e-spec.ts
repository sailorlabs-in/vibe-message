import { generateAppId, generateSecretKey } from '@vibe-message/common';
import { App } from '@vibe-message/database';

import {
  INTERNAL_APP_DESCRIPTION,
  INTERNAL_APP_NAME,
} from '../../src/app/notifications/constants/internal-app.constants';
import { InternalNotificationService } from '../../src/app/notifications/services/internal-notification.service';
import { createOwner } from '../utils/seed';
import { createWorkerApp, vibeMock, type WorkerApp } from '../utils/worker-app';

describe('Worker InternalNotificationService (e2e)', () => {
  let w: WorkerApp;
  let service: InternalNotificationService;

  beforeAll(async () => {
    w = await createWorkerApp();
    service = w.app.get(InternalNotificationService);
  });

  afterAll(async () => {
    await w.close();
  });

  beforeEach(() => vibeMock.reset());

  it('skips silently when the internal app is not seeded', async () => {
    const owner = await createOwner(w.dataSource);
    const appRepo = w.dataSource.getRepository(App);
    // Earlier gateway suites may have already seeded the internal app; hide it for this check.
    const existing = await appRepo.find({
      where: { name: INTERNAL_APP_NAME, description: INTERNAL_APP_DESCRIPTION },
    });
    if (existing.length > 0) {
      await appRepo.update(
        existing.map((a) => a.id),
        { name: `${INTERNAL_APP_NAME} (hidden)` }
      );
    }
    try {
      await service.notifyUser(owner.id, 'Alert', 'No internal app yet');
      expect(vibeMock.sent).toHaveLength(0);
    } finally {
      if (existing.length > 0) {
        await appRepo.update(
          existing.map((a) => a.id),
          { name: INTERNAL_APP_NAME }
        );
      }
    }
  });

  it('sends via vibe-message SDK once the internal app exists, and handles missing users and errors', async () => {
    const owner = await createOwner(w.dataSource);
    const appRepo = w.dataSource.getRepository(App);
    const existing = await appRepo.findOne({
      where: { name: INTERNAL_APP_NAME, description: INTERNAL_APP_DESCRIPTION },
    });
    if (!existing) {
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
    }

    // Missing user
    await service.notifyUser(999999, 'Missing', 'Body');
    expect(vibeMock.sent).toHaveLength(0);

    // Valid user
    await service.notifyUser(owner.id, 'Cron Failed', '500 from endpoint', { jobId: 1 });
    expect(vibeMock.sent).toHaveLength(1);
    expect(vibeMock.sent[0].externalUsers).toEqual([owner.email]);
    expect(vibeMock.sent[0].notificationData.title).toBe('Cron Failed');

    // SDK throws — swallowed gracefully
    vibeMock.failNext = true;
    await expect(service.notifyUser(owner.id, 'Fail', 'Swallowed')).resolves.toBeUndefined();
  });
});
