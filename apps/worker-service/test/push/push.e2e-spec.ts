import { NotificationLog } from '@vibe-message/database';
import { PushJobs } from '@vibe-message/queues';

import { createWorkerApp, QueueNames, webPushMock, type WorkerApp } from '../utils/worker-app';
import { createApp, createDevice, createNotification, createOwner } from '../utils/seed';

describe('Push processor (e2e)', () => {
  let w: WorkerApp;

  beforeAll(async () => {
    w = await createWorkerApp();
  });

  afterAll(async () => {
    await w.close();
  });

  beforeEach(() => webPushMock.reset());

  it('delivers deliver-push jobs to the targeted devices and writes notification_logs', async () => {
    const owner = await createOwner(w.dataSource);
    const app = await createApp(w.dataSource, owner);
    const target = await createDevice(w.dataSource, app, 'worker-user-1');
    await createDevice(w.dataSource, app, 'someone-else');
    const notification = await createNotification(w.dataSource, app, {
      title: 'Worker Push',
      body: 'Delivered by the worker service',
    });

    const outcome = await w.run(QueueNames.PUSH, PushJobs.DELIVER, {
      notificationId: notification.id,
      appId: app.id,
      targetUserIds: ['worker-user-1'],
    });

    expect(outcome.state).toBe('completed');
    expect(outcome.result).toMatchObject({ sent: 1, failed: 0 });
    expect(webPushMock.sent).toHaveLength(1);
    expect(webPushMock.sent[0].subscription.endpoint).toBe(
      JSON.parse(target.subscription_json).endpoint
    );
    // The browser receives the decrypted payload.
    expect(String(webPushMock.sent[0].payload)).toContain('Worker Push');

    const logs = await w.dataSource
      .getRepository(NotificationLog)
      .find({ where: { notification_id: notification.id } });
    expect(logs).toHaveLength(1);
    expect(logs[0].device_token_id).toBe(target.id);
    expect(logs[0].status).toBe('SENT');
  });

  it('records a FAILED log when the push service rejects the device', async () => {
    const owner = await createOwner(w.dataSource);
    const app = await createApp(w.dataSource, owner);
    await createDevice(w.dataSource, app, 'gone-user');
    const notification = await createNotification(w.dataSource, app, { title: 'Gone', body: 'x' });
    webPushMock.respondWith = () => ({ statusCode: 410 });

    const outcome = await w.run(
      QueueNames.PUSH,
      PushJobs.DELIVER,
      { notificationId: notification.id, appId: app.id },
      { attempts: 1 }
    );

    expect(outcome.state).toBe('completed');
    expect(outcome.result).toMatchObject({ sent: 0, failed: 1 });
    const logs = await w.dataSource
      .getRepository(NotificationLog)
      .find({ where: { notification_id: notification.id } });
    expect(logs.map((log) => log.status)).toEqual(['FAILED']);
  });
});
