import { decryptPayload, encryptPayload, SYSTEM_ENCRYPTION_KEY } from '@vibe-message/common';
import { DeviceToken, Notification, NotificationLog } from '@vibe-message/database';
import { PushJobs } from '@vibe-message/queues';
import { SdkRedisKeys } from '@vibe-message/shared-constants';
import request from 'supertest';

import { api, data } from '../utils/http';
import { createTestApp, QueueNames, type TestApp } from '../utils/test-app';
import { loginSuperAdmin } from '../utils/users';

/** SDK 1.2 server API: rich payloads, topic/property targets, options, idempotency, batch, status, cancel. */
describe('Push API v2 /push/send, /push/batch, /push/status, /push/cancel (E2E)', () => {
  let t: TestApp;
  let token: string;
  let publicAppId: string;
  let secretKey: string;
  let appDbId: number;

  const post = (path: string, body: unknown, key = secretKey) =>
    request(t.server)
      .post(`/api/push/${path}`)
      .send({ appId: publicAppId, payload: encryptPayload(body, key) });

  const notificationRow = (id: number) =>
    t.dataSource.getRepository(Notification).findOneOrFail({ where: { id } });

  const inOneHour = () => new Date(Date.now() + 60 * 60 * 1000).toISOString();

  beforeAll(async () => {
    t = await createTestApp();
    ({ token } = await loginSuperAdmin(t));

    const appRes = await api(t, 'post', '/apps', token, {
      name: 'Push v2 App',
      description: 'SDK 1.2 server API',
    });
    publicAppId = data(appRes).public_app_id;
    secretKey = data(appRes).secret_key;
    appDbId = data(appRes).id;
  });

  afterAll(async () => {
    await t.close();
  });

  describe('POST /push/send', () => {
    it('accepts and stores rich fields, targets and options', async () => {
      const notification = {
        title: 'Order shipped',
        body: 'Your order is on its way',
        badge: '/badge.png',
        tag: 'order-1',
        renotify: true,
        requireInteraction: true,
        vibrate: [200, 100, 200],
        timestamp: 1767225600000,
        lang: 'en',
        dir: 'ltr',
        actions: [
          { action: 'track', title: 'Track', url: '/orders/1' },
          { action: 'dismiss', title: 'Dismiss' },
        ],
        data: { orderId: 1 },
      };
      const res = await post('send', {
        notification,
        targets: {
          externalUserIds: ['user-1'],
          topics: ['orders', 'news'],
          properties: { plan: ['pro', 'team'], beta: true },
        },
        options: { ttl: 3600, urgency: 'high', collapseKey: 'order-1' },
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Object.keys(res.body.data).sort()).toEqual(
        ['failed', 'message', 'notificationId', 'sent'].sort()
      );

      const row = await notificationRow(res.body.data.notificationId);
      expect(decryptPayload(row.payload_json, SYSTEM_ENCRYPTION_KEY)).toEqual(notification);
      expect(JSON.parse(row.target_user_ids ?? 'null')).toEqual(['user-1']);
      expect(JSON.parse(row.target_topics ?? 'null')).toEqual(['orders', 'news']);
      expect(JSON.parse(row.target_properties ?? 'null')).toEqual({
        plan: ['pro', 'team'],
        beta: true,
      });
      expect(JSON.parse(row.options_json ?? 'null')).toEqual({
        ttl: 3600,
        urgency: 'high',
        collapseKey: 'order-1',
      });

      const preview = await api(
        t,
        'get',
        `/apps/${publicAppId}/notifications/${row.id}/preview-payload`,
        token
      );
      expect(preview.status).toBe(200);
      expect(data(preview).payload.actions).toHaveLength(2);

      const jobs = await t.jobs(QueueNames.PUSH, PushJobs.DELIVER);
      expect(jobs.some((job) => job.data.notificationId === row.id)).toBe(true);
    });

    it('keeps the old request shape working (no extras stored)', async () => {
      const res = await post('send', { notification: { title: 'Legacy' } });
      expect(res.status).toBe(200);
      const row = await notificationRow(res.body.data.notificationId);
      expect(row.target_user_ids).toBeNull();
      expect(row.target_topics).toBeNull();
      expect(row.target_properties).toBeNull();
      expect(row.options_json).toBeNull();
    });

    it.each([
      [
        'too many actions',
        {
          notification: {
            title: 'x',
            actions: [
              { action: 'a', title: 'A' },
              { action: 'b', title: 'B' },
              { action: 'c', title: 'C' },
            ],
          },
        },
        /actions/,
      ],
      [
        'a bad action id',
        { notification: { title: 'x', actions: [{ action: 'has space', title: 'A' }] } },
        /action/,
      ],
      ['a bad vibrate pattern', { notification: { title: 'x', vibrate: [100, -1] } }, /vibrate/],
      ['a bad dir', { notification: { title: 'x', dir: 'up' } }, /dir/],
      [
        'a bad collapseKey',
        { notification: { title: 'x' }, options: { collapseKey: 'not valid!' } },
        /collapseKey/,
      ],
      ['a ttl above the max', { notification: { title: 'x' }, options: { ttl: 2419201 } }, /ttl/],
      ['a negative ttl', { notification: { title: 'x' }, options: { ttl: -5 } }, /ttl/],
      [
        'a bad urgency',
        { notification: { title: 'x' }, options: { urgency: 'urgent' } },
        /urgency/,
      ],
      [
        'a bad topic',
        { notification: { title: 'x' }, targets: { topics: ['bad topic'] } },
        /topic/,
      ],
      [
        'a bad property key',
        { notification: { title: 'x' }, targets: { properties: { 'bad key': 'v' } } },
        /properties/,
      ],
      [
        'an object property value',
        { notification: { title: 'x' }, targets: { properties: { plan: { a: 1 } } } },
        /properties/,
      ],
      [
        'a too long idempotencyKey',
        { notification: { title: 'x' }, idempotencyKey: 'k'.repeat(256) },
        /idempotencyKey/,
      ],
      ['a missing title', { notification: { body: 'no title' } }, /title/],
    ])('rejects %s with common.validation-error', async (_label, body, message) => {
      const before = await t.dataSource.getRepository(Notification).count();
      const res = await post('send', body);
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.errorCode).toBe('common.validation-error');
      expect(res.body.message).toMatch(message);
      expect(await t.dataSource.getRepository(Notification).count()).toBe(before);
    });

    it('rejects a payload encrypted with the wrong secret key', async () => {
      const res = await post('send', { notification: { title: 'x' } }, 'sk_wrong');
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe('payload.invalid-encryption');
    });

    it('replays an idempotent send: same data, one row', async () => {
      const key = `order-42-${Date.now()}`;
      const body = { notification: { title: 'Once only' }, idempotencyKey: key };
      const repo = t.dataSource.getRepository(Notification);
      const before = await repo.count();

      const first = await post('send', body);
      const second = await post('send', body);

      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
      expect(second.body).toEqual(first.body);
      expect(await repo.count()).toBe(before + 1);

      const stored = await t.redis.client.get(SdkRedisKeys.idempotency(appDbId, key));
      expect(JSON.parse(stored ?? '{}').notificationId).toBe(first.body.data.notificationId);
    });

    it('releases the idempotency key when the send fails validation', async () => {
      const key = `retry-${Date.now()}`;
      const bad = await post('send', { notification: {}, idempotencyKey: key });
      expect(bad.status).toBe(400);

      const good = await post('send', { notification: { title: 'Retry' }, idempotencyKey: key });
      expect(good.status).toBe(200);
      expect(good.body.data.notificationId).toBeDefined();
    });
  });

  describe('POST /push/batch', () => {
    it('sends each message and reports per-item errors', async () => {
      const res = await post('batch', {
        messages: [
          { notification: { title: 'One' }, targets: { topics: ['news'] } },
          { notification: { title: 'Two' }, options: { collapseKey: 'bad key!' } },
          { notification: { title: 'Three' }, scheduledAt: inOneHour() },
        ],
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const { results } = res.body.data;
      expect(results).toHaveLength(3);

      expect(results[0]).toMatchObject({ index: 0, success: true });
      expect(results[0].notificationId).toEqual(expect.any(Number));
      expect(results[1]).toMatchObject({
        index: 1,
        success: false,
        errorCode: 'common.validation-error',
      });
      expect(results[1].message).toMatch(/messages\[1\]\.options\.collapseKey/);
      expect(results[1].notificationId).toBeUndefined();
      expect(results[2]).toMatchObject({ index: 2, success: true });

      const first = await notificationRow(results[0].notificationId);
      expect(JSON.parse(first.target_topics ?? 'null')).toEqual(['news']);
      const third = await notificationRow(results[2].notificationId);
      expect(third.scheduled_at).not.toBeNull();
    });

    it('honours idempotency keys per message', async () => {
      const key = `batch-${Date.now()}`;
      const res = await post('batch', {
        messages: [
          { notification: { title: 'A' }, idempotencyKey: key },
          { notification: { title: 'A again' }, idempotencyKey: key },
        ],
      });
      expect(res.status).toBe(200);
      const [a, b] = res.body.data.results;
      expect(a.success).toBe(true);
      expect(b.success).toBe(true);
      expect(b.notificationId).toBe(a.notificationId);
    });

    it('rejects more than 100 messages with push.batch-too-large', async () => {
      const messages = Array.from({ length: 101 }, (_, i) => ({
        notification: { title: `#${i}` },
      }));
      const res = await post('batch', { messages });
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe('push.batch-too-large');
    });

    it('rejects an empty batch', async () => {
      const res = await post('batch', { messages: [] });
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe('common.validation-error');
    });

    it('rejects a payload encrypted with the wrong secret key', async () => {
      const res = await post('batch', { messages: [{ notification: { title: 'x' } }] }, 'sk_bad');
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe('payload.invalid-encryption');
    });
  });

  describe('POST /push/status and /push/cancel', () => {
    it('reports a pending notification with stats and logs', async () => {
      const sent = await post('send', { notification: { title: 'Status me' } });
      const notificationId = sent.body.data.notificationId as number;

      const devices = t.dataSource.getRepository(DeviceToken);
      const [d1, d2, d3] = await devices.save(
        ['status-a', 'status-b', 'status-c'].map((user) =>
          devices.create({
            app_id: appDbId,
            external_user_id: user,
            subscription_json: JSON.stringify({ endpoint: `https://push.example/${user}` }),
          })
        )
      );
      const logs = t.dataSource.getRepository(NotificationLog);
      const now = new Date();
      await logs.save([
        logs.create({
          notification_id: notificationId,
          device_token_id: d1.id,
          status: 'DELIVERED',
          sent_at: now,
          delivered_at: now,
          clicked_at: now,
          clicked_action: 'open',
        }),
        logs.create({
          notification_id: notificationId,
          device_token_id: d2.id,
          status: 'SENT',
          sent_at: now,
          dismissed_at: now,
        }),
        logs.create({
          notification_id: notificationId,
          device_token_id: d3.id,
          status: 'SKIPPED',
          error_message: 'DEVICE_MUTED',
        }),
      ]);

      const res = await post('status', { notificationId });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        notificationId,
        status: 'pending',
        scheduledAt: null,
        dispatchedAt: null,
        cancelledAt: null,
        stats: {
          total: 3,
          pending: 0,
          sent: 1,
          delivered: 1,
          failed: 0,
          skipped: 1,
          clicked: 1,
          dismissed: 1,
        },
      });
      expect(res.body.data.logs).toBeUndefined();

      const withLogs = await post('status', { notificationId, includeLogs: true });
      expect(withLogs.status).toBe(200);
      const rows = withLogs.body.data.logs;
      expect(rows).toHaveLength(3);
      expect(rows[0]).toMatchObject({
        externalUserId: 'status-a',
        status: 'DELIVERED',
        clickedAction: 'open',
      });
      expect(rows[0].logId).toEqual(expect.any(Number));
      expect(rows[2]).toMatchObject({
        externalUserId: 'status-c',
        status: 'SKIPPED',
        errorMessage: 'DEVICE_MUTED',
      });
    });

    it('reports dispatched once the worker stamped dispatched_at', async () => {
      const sent = await post('send', { notification: { title: 'Dispatched' } });
      const notificationId = sent.body.data.notificationId as number;
      await t.dataSource
        .getRepository(Notification)
        .update(notificationId, { dispatched_at: new Date() });

      const res = await post('status', { notificationId });
      expect(res.body.data.status).toBe('dispatched');
      expect(res.body.data.dispatchedAt).not.toBeNull();
    });

    it('cancels a scheduled notification and removes its delayed job', async () => {
      const sent = await post('send', {
        notification: { title: 'Later' },
        scheduledAt: inOneHour(),
      });
      const notificationId = sent.body.data.notificationId as number;
      expect(
        await t.queue(QueueNames.PUSH).getJob(`scheduled-push-${notificationId}`)
      ).toBeTruthy();

      const scheduled = await post('status', { notificationId });
      expect(scheduled.body.data.status).toBe('scheduled');
      expect(scheduled.body.data.stats.total).toBe(0);

      const scheduledIds = async () =>
        data<{ id: number }[]>(
          await api(t, 'get', `/apps/${publicAppId}/notifications?scheduled=true`, token)
        ).map((n) => n.id);
      expect(await scheduledIds()).toContain(notificationId);

      const res = await post('cancel', { notificationId });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true, data: { notificationId, cancelled: true } });

      expect(await t.queue(QueueNames.PUSH).getJob(`scheduled-push-${notificationId}`)).toBeFalsy();
      expect((await notificationRow(notificationId)).cancelled_at).not.toBeNull();

      const status = await post('status', { notificationId });
      expect(status.body.data.status).toBe('cancelled');
      expect(status.body.data.cancelledAt).not.toBeNull();

      expect(await scheduledIds()).not.toContain(notificationId);

      const again = await post('cancel', { notificationId });
      expect(again.status).toBe(409);
      expect(again.body.errorCode).toBe('notification.not-cancellable');
    });

    it('refuses to cancel an immediate notification', async () => {
      const sent = await post('send', { notification: { title: 'Now' } });
      const res = await post('cancel', { notificationId: sent.body.data.notificationId });
      expect(res.status).toBe(409);
      expect(res.body.errorCode).toBe('notification.not-cancellable');
    });

    it('refuses to cancel a scheduled notification that was already dispatched', async () => {
      const sent = await post('send', {
        notification: { title: 'Soon' },
        scheduledAt: inOneHour(),
      });
      const notificationId = sent.body.data.notificationId as number;
      await t.dataSource
        .getRepository(Notification)
        .update(notificationId, { dispatched_at: new Date() });

      const res = await post('cancel', { notificationId });
      expect(res.status).toBe(409);
      expect(res.body.errorCode).toBe('notification.not-cancellable');
    });

    it('answers 404 for an unknown or foreign notification id', async () => {
      const unknown = await post('cancel', { notificationId: 2147483000 });
      expect(unknown.status).toBe(404);
      expect(unknown.body.errorCode).toBe('notification.not-found');

      const otherApp = await api(t, 'post', '/apps', token, { name: 'Other push app' });
      const otherSent = await request(t.server)
        .post('/api/push/send')
        .send({
          appId: data(otherApp).public_app_id,
          payload: encryptPayload(
            { notification: { title: 'Other' }, scheduledAt: inOneHour() },
            data(otherApp).secret_key
          ),
        });
      const foreignId = otherSent.body.data.notificationId as number;

      const foreignStatus = await post('status', { notificationId: foreignId });
      expect(foreignStatus.status).toBe(404);
      const foreignCancel = await post('cancel', { notificationId: foreignId });
      expect(foreignCancel.status).toBe(404);
    });

    it('validates notificationId', async () => {
      const res = await post('status', { notificationId: 'abc' });
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe('common.validation-error');
    });

    it('rejects a payload encrypted with the wrong secret key', async () => {
      const status = await post('status', { notificationId: 1 }, 'sk_bad');
      expect(status.body.errorCode).toBe('payload.invalid-encryption');
      const cancel = await post('cancel', { notificationId: 1 }, 'sk_bad');
      expect(cancel.body.errorCode).toBe('payload.invalid-encryption');
    });
  });
});
