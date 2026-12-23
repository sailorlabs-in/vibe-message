import {
  DripCampaign,
  DripSentLog,
  DripStep,
  Notification,
  SystemSettings,
} from '@vibe-message/database';
import { CronJobs } from '@vibe-message/queues';

import { PushDispatchService } from '../../src/app/push/services/push-dispatch.service';
import { createApp, createDevice, createOwner } from '../utils/seed';
import { createWorkerApp, QueueNames, type WorkerApp } from '../utils/worker-app';

describe('Scheduler processor and PushDispatchService (e2e)', () => {
  let w: WorkerApp;

  beforeAll(async () => {
    w = await createWorkerApp();
  });

  afterAll(async () => {
    await w.close();
  });

  it('ignores unknown scheduler job names', async () => {
    const outcome = await w.run(QueueNames.SCHEDULER_CRON, 'unknown-job', {});
    expect(outcome).toMatchObject({ state: 'completed', result: { ignored: true } });
  });

  it('deletes notifications older than app or default retention days during cleanup', async () => {
    const owner = await createOwner(w.dataSource);
    const appDefault = await createApp(w.dataSource, owner);
    const appCustom = await createApp(w.dataSource, owner);
    await w.dataSource.query('UPDATE apps SET retention_days = $1 WHERE id = $2', [
      3,
      appCustom.id,
    ]);

    const settingsRepo = w.dataSource.getRepository(SystemSettings);
    const existing = await settingsRepo.findOne({ where: { id: 1 } });
    const prevRetention = existing?.default_retention_days;
    if (!existing) {
      await settingsRepo.save(settingsRepo.create({ id: 1, default_retention_days: 14 }));
    } else if (existing.default_retention_days !== 14) {
      await settingsRepo.update(1, { default_retention_days: 14 });
    }

    const notifRepo = w.dataSource.getRepository(Notification);
    const oldDefault = await notifRepo.save(
      notifRepo.create({
        app_id: appDefault.id,
        payload_json: JSON.stringify({ title: 'Old default' }),
        is_silent: false,
      })
    );
    const freshDefault = await notifRepo.save(
      notifRepo.create({
        app_id: appDefault.id,
        payload_json: JSON.stringify({ title: 'Fresh default' }),
        is_silent: false,
      })
    );
    const oldCustom = await notifRepo.save(
      notifRepo.create({
        app_id: appCustom.id,
        payload_json: JSON.stringify({ title: 'Old custom' }),
        is_silent: false,
      })
    );
    const futureScheduled = await notifRepo.save(
      notifRepo.create({
        app_id: appDefault.id,
        payload_json: JSON.stringify({ title: 'Future scheduled' }),
        is_silent: false,
        scheduled_at: new Date(Date.now() + 30 * 86400_000),
      })
    );

    await w.dataSource.query(
      `UPDATE notifications SET created_at = NOW() - INTERVAL '20 days' WHERE id = $1`,
      [oldDefault.id]
    );
    await w.dataSource.query(
      `UPDATE notifications SET created_at = NOW() - INTERVAL '5 days' WHERE id = $1`,
      [oldCustom.id]
    );
    await w.dataSource.query(
      `UPDATE notifications SET created_at = NOW() - INTERVAL '20 days' WHERE id = $1`,
      [futureScheduled.id]
    );

    try {
      const outcome = await w.run(QueueNames.SCHEDULER_CRON, CronJobs.CLEANUP, { manual: true });
      expect(outcome.state).toBe('completed');

      expect(await notifRepo.findOne({ where: { id: oldDefault.id } })).toBeNull();
      expect(await notifRepo.findOne({ where: { id: oldCustom.id } })).toBeNull();
      expect(await notifRepo.findOne({ where: { id: freshDefault.id } })).not.toBeNull();
      expect(await notifRepo.findOne({ where: { id: futureScheduled.id } })).not.toBeNull();
    } finally {
      if (prevRetention !== undefined && prevRetention !== 14) {
        await settingsRepo.update(1, { default_retention_days: prevRetention });
      }
    }
  });

  it('enqueues due scheduled pushes and handles drip campaign steps at device local time', async () => {
    const owner = await createOwner(w.dataSource);
    const app = await createApp(w.dataSource, owner);
    const device = await createDevice(w.dataSource, app, 'drip-user-1');

    // Compute current UTC HH:MM:00 directly from Postgres to match the SQL query
    const [{ hhmm }] = await w.dataSource.query(
      `SELECT TO_CHAR(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'HH24:MI:00') AS hhmm`
    );
    await w.dataSource.query(
      `UPDATE device_tokens SET timezone = 'UTC', drip_anchor_date = NOW() - INTERVAL '2 days' WHERE id = $1`,
      [device.id]
    );

    // 1. Due scheduled notification with target list
    const notifRepo = w.dataSource.getRepository(Notification);
    const duePush = await notifRepo.save(
      notifRepo.create({
        app_id: app.id,
        payload_json: JSON.stringify({ title: 'Scheduled Now', body: 'hi' }),
        is_silent: false,
        scheduled_at: new Date(Date.now() - 60_000),
        target_user_ids: JSON.stringify(['drip-user-1']),
        dispatched_at: null,
      })
    );

    // 2. Due scheduled notification with malformed target_user_ids (still dispatches to all)
    const badTargetsPush = await notifRepo.save(
      notifRepo.create({
        app_id: app.id,
        payload_json: JSON.stringify({ title: 'Bad targets' }),
        is_silent: false,
        scheduled_at: new Date(Date.now() - 60_000),
        target_user_ids: '{not-json',
        dispatched_at: null,
      })
    );

    // 3. Drip campaign with matching step, empty-time step, and malformed-JSON step
    const campaign = await w.dataSource
      .getRepository(DripCampaign)
      .save(
        w.dataSource
          .getRepository(DripCampaign)
          .create({ app_id: app.id, name: 'E2E Drip', is_active: true })
      );
    const stepRepo = w.dataSource.getRepository(DripStep);
    const matchingStep = await stepRepo.save(
      stepRepo.create({
        campaign_id: campaign.id,
        step_number: 1,
        delay_days: 0,
        scheduled_at_local_time: hhmm,
        notification_payload_json: JSON.stringify({ title: 'Welcome Drip', body: 'Step 1' }),
      })
    );
    await stepRepo.save(
      stepRepo.create({
        campaign_id: campaign.id,
        step_number: 2,
        delay_days: 0,
        scheduled_at_local_time: null,
        notification_payload_json: JSON.stringify({ title: 'No time' }),
      })
    );
    await stepRepo.save(
      stepRepo.create({
        campaign_id: campaign.id,
        step_number: 3,
        delay_days: 0,
        scheduled_at_local_time: hhmm,
        notification_payload_json: '{bad-json',
      })
    );

    const outcome = await w.run(QueueNames.SCHEDULER_CRON, CronJobs.SCHEDULER, { manual: true });
    expect(outcome.state).toBe('completed');

    const refreshedDue = await notifRepo.findOneByOrFail({ id: duePush.id });
    const refreshedBad = await notifRepo.findOneByOrFail({ id: badTargetsPush.id });
    expect(refreshedDue.dispatched_at).not.toBeNull();
    expect(refreshedBad.dispatched_at).not.toBeNull();

    const sentLogs = await w.dataSource
      .getRepository(DripSentLog)
      .find({ where: { drip_step_id: matchingStep.id, device_token_id: device.id } });
    expect(sentLogs).toHaveLength(1);

    // Second run must not duplicate drip_sent_logs
    const second = await w.run(QueueNames.SCHEDULER_CRON, CronJobs.SCHEDULER, { manual: true });
    expect(second.state).toBe('completed');
    const sentLogsAfter = await w.dataSource
      .getRepository(DripSentLog)
      .find({ where: { drip_step_id: matchingStep.id, device_token_id: device.id } });
    expect(sentLogsAfter).toHaveLength(1);
  });

  it('PushDispatchService handles immediate, delayed (<=24h), and far-future (>24h) pushes', async () => {
    const dispatch = w.app.get(PushDispatchService);
    const owner = await createOwner(w.dataSource);
    const app = await createApp(w.dataSource, owner);

    const immediate = await dispatch.sendPushNotification(app.id, { title: 'Now' }, ['u1']);
    expect(immediate.queued).toBe(true);
    expect(immediate.notificationId).toBeGreaterThan(0);

    const soon = await dispatch.sendPushNotification(
      app.id,
      { title: 'Soon' },
      undefined,
      new Date(Date.now() + 3600_000)
    );
    expect(soon.queued).toBe(true);

    const far = await dispatch.sendPushNotification(
      app.id,
      { title: 'Later' },
      undefined,
      new Date(Date.now() + 48 * 3600_000)
    );
    expect(far.queued).toBe(false);
  });
});
