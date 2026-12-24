import { encryptPayload } from '@vibe-message/common';
import { SdkLimits } from '@vibe-message/shared-constants';

import { DeviceTopicsService } from '../../src/app/devices/services/device-topics.service';
import { api, data } from '../utils/http';
import { createTestApp, type TestApp } from '../utils/test-app';
import { loginSuperAdmin } from '../utils/users';

/** SDK 1.2 device routes: refresh-subscription, topics, properties, mute, track-event. */
describe('SDK device features (E2E)', () => {
  let t: TestApp;
  let token: string;
  let appDbId: number;
  let publicAppId: string;
  let publicKey: string;

  const run = Date.now().toString(36);
  let seq = 0;
  const uniq = (prefix: string) => `${prefix}-${run}-${++seq}`;

  const subscription = (tag = uniq('ep')) => ({
    endpoint: `https://fcm.googleapis.com/fcm/send/${tag}`,
    keys: { auth: 'kEwE1234567890abcdef', p256dh: 'BNcR1234567890abcdefghijklmnop' },
  });

  const encrypted = (route: string, body: Record<string, unknown>, key = publicKey) =>
    api(t, 'post', route, null, { appId: publicAppId, payload: encryptPayload(body, key) });

  const register = async (externalUserId: string, sub = subscription()) => {
    const res = await encrypted('/sdk/register-device', {
      publicKey,
      externalUserId,
      subscription: sub,
      timezone: 'UTC',
    });
    expect(res.status).toBe(201);
    return { deviceId: data(res).deviceId as number, sub };
  };

  const query = <T = any>(sql: string, params: unknown[] = []): Promise<T[]> =>
    t.dataSource.query(sql, params);

  beforeAll(async () => {
    t = await createTestApp();
    ({ token } = await loginSuperAdmin(t));
    const res = await api(t, 'post', '/apps', token, { name: `SDK device features ${run}` });
    publicAppId = data(res).public_app_id;
    publicKey = data(res).public_key;
    const [row] = await query<{ id: number }>('SELECT id FROM apps WHERE public_app_id = $1', [
      publicAppId,
    ]);
    appDbId = row.id;
  });

  afterAll(async () => {
    await t.close();
  });

  describe('POST /sdk/refresh-subscription', () => {
    it('replaces the subscription of the device on the old endpoint, keeping user, topics and properties', async () => {
      const user = uniq('refresh');
      const { deviceId, sub } = await register(user);
      await encrypted('/sdk/topics', { publicKey, externalUserId: user, subscribe: ['news'] });
      await encrypted('/sdk/properties', {
        publicKey,
        externalUserId: user,
        properties: { plan: 'pro' },
      });

      const newSub = subscription();
      const res = await api(t, 'post', '/sdk/refresh-subscription', null, {
        appId: publicAppId,
        oldEndpoint: sub.endpoint,
        subscription: newSub,
        timezone: 'Asia/Kolkata',
      });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true, data: { updated: 1 } });

      const [row] = await query(
        'SELECT external_user_id, subscription_json, timezone, properties FROM device_tokens WHERE id = $1',
        [deviceId]
      );
      expect(row.external_user_id).toBe(user);
      expect(JSON.parse(row.subscription_json).endpoint).toBe(newSub.endpoint);
      expect(row.timezone).toBe('Asia/Kolkata');
      expect(row.properties).toEqual({ plan: 'pro' });
      const topics = await query('SELECT topic FROM device_topics WHERE device_token_id = $1', [
        deviceId,
      ]);
      expect(topics.map((r) => r.topic)).toEqual(['news']);
    });

    it('updates every active row on the old endpoint and keeps the timezone when omitted', async () => {
      const sub = subscription();
      const a = await register(uniq('refresh-a'), sub);
      const b = await register(uniq('refresh-b'), sub);
      const newSub = subscription();

      const res = await api(t, 'post', '/sdk/refresh-subscription', null, {
        appId: publicAppId,
        oldEndpoint: sub.endpoint,
        subscription: newSub,
      });
      expect(res.status).toBe(200);
      expect(data(res).updated).toBe(2);
      const rows = await query(
        'SELECT subscription_json, timezone FROM device_tokens WHERE id = ANY($1)',
        [[a.deviceId, b.deviceId]]
      );
      for (const row of rows) {
        expect(JSON.parse(row.subscription_json).endpoint).toBe(newSub.endpoint);
        expect(row.timezone).toBe('UTC');
      }
    });

    it('answers 404 device.not-found for an unknown endpoint', async () => {
      const res = await api(t, 'post', '/sdk/refresh-subscription', null, {
        appId: publicAppId,
        oldEndpoint: 'https://fcm.googleapis.com/fcm/send/never-registered',
        subscription: subscription(),
      });
      expect(res.status).toBe(404);
      expect(res.body.errorCode).toBe('device.not-found');
    });

    it('ignores inactive devices on the old endpoint', async () => {
      const user = uniq('refresh-inactive');
      const { sub } = await register(user);
      await encrypted('/sdk/unregister-device', { externalUserId: user, endpoint: sub.endpoint });

      const res = await api(t, 'post', '/sdk/refresh-subscription', null, {
        appId: publicAppId,
        oldEndpoint: sub.endpoint,
        subscription: subscription(),
      });
      expect(res.status).toBe(404);
      expect(res.body.errorCode).toBe('device.not-found');
    });

    it('answers 404 app.not-found for an unknown app', async () => {
      const res = await api(t, 'post', '/sdk/refresh-subscription', null, {
        appId: 'app_does_not_exist',
        oldEndpoint: 'https://fcm.googleapis.com/fcm/send/x',
        subscription: subscription(),
      });
      expect(res.status).toBe(404);
      expect(res.body.errorCode).toBe('app.not-found');
    });

    it.each([
      [
        'missing oldEndpoint',
        { subscription: { endpoint: 'https://x', keys: { auth: 'a', p256dh: 'b' } } },
      ],
      [
        'missing subscription keys',
        { oldEndpoint: 'https://x', subscription: { endpoint: 'https://y' } },
      ],
      [
        'invalid timezone',
        {
          oldEndpoint: 'https://x',
          subscription: { endpoint: 'https://y', keys: { auth: 'a', p256dh: 'b' } },
          timezone: 'Mars/Base',
        },
      ],
    ])('answers 400 common.validation-error for %s', async (_label, body) => {
      const res = await api(t, 'post', '/sdk/refresh-subscription', null, {
        appId: publicAppId,
        ...body,
      });
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe('common.validation-error');
    });
  });

  describe('POST /sdk/topics', () => {
    it('subscribes, reads and unsubscribes the devices of a user', async () => {
      const user = uniq('topics');
      const a = await register(user);
      await register(user);

      let res = await encrypted('/sdk/topics', {
        publicKey,
        externalUserId: user,
        subscribe: ['sports', 'news', 'news'],
      });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true, data: { topics: ['news', 'sports'] } });

      const [{ count }] = await query(
        `SELECT COUNT(*)::int AS count FROM device_topics dt JOIN device_tokens d ON d.id = dt.device_token_id
         WHERE d.external_user_id = $1 AND dt.app_id = $2`,
        [user, appDbId]
      );
      expect(count).toBe(4);

      // Subscribing again is idempotent.
      res = await encrypted('/sdk/topics', {
        publicKey,
        externalUserId: user,
        subscribe: ['news'],
      });
      expect(data(res).topics).toEqual(['news', 'sports']);

      // Device-scoped unsubscribe.
      res = await encrypted('/sdk/topics', {
        publicKey,
        externalUserId: user,
        endpoint: a.sub.endpoint,
        unsubscribe: ['sports'],
      });
      expect(data(res).topics).toEqual(['news']);

      // Read all devices of the user (empty arrays): the other device still has sports.
      res = await encrypted('/sdk/topics', {
        publicKey,
        externalUserId: user,
        subscribe: [],
        unsubscribe: [],
      });
      expect(data(res).topics).toEqual(['news', 'sports']);
    });

    it('shows topics on the dashboard topic list (active devices only)', async () => {
      const topic = uniq('dash').replace(/[^A-Za-z0-9_-]/g, '_');
      const user = uniq('topics-dash');
      const { sub } = await register(user);
      await register(uniq('topics-dash-2'));
      await encrypted('/sdk/topics', { publicKey, externalUserId: user, subscribe: [topic] });

      const service = t.app.get(DeviceTopicsService);
      let list = await service.listAppTopics(appDbId);
      expect(list.find((r) => r.topic === topic)).toEqual({ topic, deviceCount: 1 });
      const names = list.map((r) => r.topic);
      expect([...names].sort()).toEqual(names);

      await encrypted('/sdk/unregister-device', { externalUserId: user, endpoint: sub.endpoint });
      list = await service.listAppTopics(appDbId);
      expect(list.find((r) => r.topic === topic)).toBeUndefined();
    });

    it('rejects invalid topic names, too many topics per request and conflicting lists', async () => {
      const user = uniq('topics-invalid');
      await register(user);

      for (const payload of [
        { subscribe: ['has space'] },
        { subscribe: ['x'.repeat(65)] },
        { subscribe: [42] },
        { subscribe: 'news' },
        { subscribe: ['a'], unsubscribe: ['a'] },
        {
          subscribe: Array.from(
            { length: SdkLimits.MAX_TOPICS_PER_REQUEST + 1 },
            (_, i) => `t${i}`
          ),
        },
      ]) {
        const res = await encrypted('/sdk/topics', { publicKey, externalUserId: user, ...payload });
        expect(res.status).toBe(400);
        expect(res.body.errorCode).toBe('common.validation-error');
      }
    });

    it(`enforces at most ${SdkLimits.MAX_TOPICS_PER_DEVICE} topics per device and changes nothing past it`, async () => {
      const user = uniq('topics-limit');
      await register(user);
      const batch = (from: number) =>
        Array.from({ length: SdkLimits.MAX_TOPICS_PER_REQUEST }, (_, i) => `topic${from + i}`);

      for (
        let from = 0;
        from < SdkLimits.MAX_TOPICS_PER_DEVICE;
        from += SdkLimits.MAX_TOPICS_PER_REQUEST
      ) {
        const res = await encrypted('/sdk/topics', {
          publicKey,
          externalUserId: user,
          subscribe: batch(from),
        });
        expect(res.status).toBe(200);
      }

      const res = await encrypted('/sdk/topics', {
        publicKey,
        externalUserId: user,
        subscribe: ['one-too-many'],
      });
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe('common.validation-error');

      const read = await encrypted('/sdk/topics', { publicKey, externalUserId: user });
      expect(data(read).topics).toHaveLength(SdkLimits.MAX_TOPICS_PER_DEVICE);
      expect(data(read).topics).not.toContain('one-too-many');

      // Swapping one topic for another in the same request stays within the limit.
      const swap = await encrypted('/sdk/topics', {
        publicKey,
        externalUserId: user,
        unsubscribe: ['topic0'],
        subscribe: ['replacement'],
      });
      expect(swap.status).toBe(200);
      expect(data(swap).topics).toContain('replacement');
    });

    it('answers 404 device.not-found for a user without active devices', async () => {
      const res = await encrypted('/sdk/topics', {
        publicKey,
        externalUserId: uniq('nobody'),
        subscribe: ['news'],
      });
      expect(res.status).toBe(404);
      expect(res.body.errorCode).toBe('device.not-found');
    });
  });

  describe('POST /sdk/properties', () => {
    it('merges properties, deletes keys set to null and replaces on request', async () => {
      const user = uniq('props');
      const { deviceId } = await register(user);

      let res = await encrypted('/sdk/properties', {
        publicKey,
        externalUserId: user,
        properties: { plan: 'pro', age: 30, beta: true, country: 'IN' },
      });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        data: { properties: { plan: 'pro', age: 30, beta: true, country: 'IN' } },
      });

      res = await encrypted('/sdk/properties', {
        publicKey,
        externalUserId: user,
        properties: { plan: 'free', beta: null, missing: null },
      });
      expect(data(res).properties).toEqual({ plan: 'free', age: 30, country: 'IN' });

      res = await encrypted('/sdk/properties', {
        publicKey,
        externalUserId: user,
        properties: { lang: 'de', gone: null },
        replace: true,
      });
      expect(data(res).properties).toEqual({ lang: 'de' });

      const [row] = await query('SELECT properties FROM device_tokens WHERE id = $1', [deviceId]);
      expect(row.properties).toEqual({ lang: 'de' });
    });

    it('applies only to the given endpoint', async () => {
      const user = uniq('props-scope');
      const a = await register(user);
      const b = await register(user);

      await encrypted('/sdk/properties', {
        publicKey,
        externalUserId: user,
        endpoint: a.sub.endpoint,
        properties: { only: 'a' },
      });
      const rows = await query('SELECT id, properties FROM device_tokens WHERE id = ANY($1)', [
        [a.deviceId, b.deviceId],
      ]);
      const byId = new Map(rows.map((r) => [r.id, r.properties]));
      expect(byId.get(a.deviceId)).toEqual({ only: 'a' });
      expect(byId.get(b.deviceId)).toEqual({});
    });

    it('rejects invalid keys, values and sizes', async () => {
      const user = uniq('props-invalid');
      await register(user);
      const tooMany = Object.fromEntries(
        Array.from({ length: SdkLimits.MAX_PROPERTIES_PER_DEVICE + 1 }, (_, i) => [`k${i}`, i])
      );

      for (const payload of [
        { properties: { 'bad key': 'x' } },
        { properties: { nested: { a: 1 } } },
        { properties: { list: ['a'] } },
        { properties: { long: 'x'.repeat(SdkLimits.MAX_PROPERTY_STRING_LENGTH + 1) } },
        { properties: ['a'] },
        { properties: { a: 'b' }, replace: 'yes' },
        { properties: tooMany },
      ]) {
        const res = await encrypted('/sdk/properties', {
          publicKey,
          externalUserId: user,
          ...payload,
        });
        expect(res.status).toBe(400);
        expect(res.body.errorCode).toBe('common.validation-error');
      }
    });

    it('rejects a merge that would exceed the per-device limit and keeps the old properties', async () => {
      const user = uniq('props-limit');
      await register(user);
      const half = (prefix: string) =>
        Object.fromEntries(
          Array.from({ length: SdkLimits.MAX_PROPERTIES_PER_DEVICE / 2 + 1 }, (_, i) => [
            `${prefix}${i}`,
            i,
          ])
        );

      let res = await encrypted('/sdk/properties', {
        publicKey,
        externalUserId: user,
        properties: half('a'),
      });
      expect(res.status).toBe(200);
      res = await encrypted('/sdk/properties', {
        publicKey,
        externalUserId: user,
        properties: half('b'),
      });
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe('common.validation-error');

      res = await encrypted('/sdk/properties', { publicKey, externalUserId: user, properties: {} });
      expect(data(res).properties).toEqual(half('a'));
    });
  });

  describe('POST /sdk/mute', () => {
    it('mutes until a future time and unmutes with a past time or null', async () => {
      const user = uniq('mute');
      const { deviceId } = await register(user);
      const until = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

      let res = await encrypted('/sdk/mute', { publicKey, externalUserId: user, until });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true, data: { mutedUntil: until } });
      let [row] = await query('SELECT muted_until FROM device_tokens WHERE id = $1', [deviceId]);
      expect(row.muted_until).not.toBeNull();

      res = await encrypted('/sdk/mute', {
        publicKey,
        externalUserId: user,
        until: new Date(Date.now() - 60_000).toISOString(),
      });
      expect(res.status).toBe(200);
      expect(data(res).mutedUntil).toBeNull();
      [row] = await query('SELECT muted_until FROM device_tokens WHERE id = $1', [deviceId]);
      expect(row.muted_until).toBeNull();

      await encrypted('/sdk/mute', { publicKey, externalUserId: user, until });
      res = await encrypted('/sdk/mute', { publicKey, externalUserId: user, until: null });
      expect(data(res).mutedUntil).toBeNull();
      [row] = await query('SELECT muted_until FROM device_tokens WHERE id = $1', [deviceId]);
      expect(row.muted_until).toBeNull();
    });

    it('rejects a missing, malformed or too distant until', async () => {
      const user = uniq('mute-invalid');
      await register(user);
      for (const payload of [
        {},
        { until: 'not-a-date' },
        { until: 12345 },
        { until: new Date(Date.now() + 31 * 24 * 60 * 60 * 1000).toISOString() },
      ]) {
        const res = await encrypted('/sdk/mute', { publicKey, externalUserId: user, ...payload });
        expect(res.status).toBe(400);
        expect(res.body.errorCode).toBe('common.validation-error');
      }
    });
  });

  describe('credentials on the encrypted routes', () => {
    it.each(['/sdk/topics', '/sdk/properties', '/sdk/mute'])(
      '%s rejects a wrong public key, a bad ciphertext and a missing payload',
      async (route) => {
        const user = uniq('creds');
        await register(user);
        const body = { externalUserId: user, subscribe: [], properties: {}, until: null };

        let res = await encrypted(route, { ...body, publicKey: 'pk_wrong' });
        expect(res.status).toBe(403);
        expect(res.body.errorCode).toBe('app.invalid-sdk-credentials');

        res = await encrypted(route, { ...body, publicKey }, 'some-other-key');
        expect(res.status).toBe(400);
        expect(res.body.errorCode).toBe('payload.invalid-encryption');

        res = await api(t, 'post', route, null, { appId: publicAppId });
        expect(res.status).toBe(400);
        expect(res.body.errorCode).toBe('payload.required');

        res = await encrypted(route, { ...body, publicKey, externalUserId: '' });
        expect(res.status).toBe(400);
        expect(res.body.errorCode).toBe('common.validation-error');
      }
    );

    it('rejects every device route of a deactivated app', async () => {
      const created = await api(t, 'post', '/apps', token, { name: `Inactive ${run}` });
      const inactiveAppId = data(created).public_app_id;
      const inactiveKey = data(created).public_key;
      const user = uniq('inactive');
      const sub = subscription();
      const reg = await api(t, 'post', '/sdk/register-device', null, {
        appId: inactiveAppId,
        payload: encryptPayload(
          { publicKey: inactiveKey, externalUserId: user, subscription: sub },
          inactiveKey
        ),
      });
      expect(reg.status).toBe(201);

      const patched = await api(t, 'patch', `/apps/${inactiveAppId}`, token, { is_active: false });
      expect(patched.status).toBe(200);

      const inactiveCodes = ['app.inactive', 'app.not-found'];
      for (const route of ['/sdk/topics', '/sdk/properties', '/sdk/mute']) {
        const res = await api(t, 'post', route, null, {
          appId: inactiveAppId,
          payload: encryptPayload(
            { publicKey: inactiveKey, externalUserId: user, properties: {}, until: null },
            inactiveKey
          ),
        });
        expect([403, 404]).toContain(res.status);
        expect(inactiveCodes).toContain(res.body.errorCode);
      }
      const refresh = await api(t, 'post', '/sdk/refresh-subscription', null, {
        appId: inactiveAppId,
        oldEndpoint: sub.endpoint,
        subscription: subscription(),
      });
      expect([403, 404]).toContain(refresh.status);
      expect(inactiveCodes).toContain(refresh.body.errorCode);
    });
  });

  describe('POST /sdk/track-event', () => {
    let deviceId: number;

    const createLog = async (status: string, deliveredAt: Date | null = null) => {
      const [notification] = await query<{ id: number }>(
        `INSERT INTO notifications (app_id, payload_json, is_silent) VALUES ($1, $2, false) RETURNING id`,
        [appDbId, JSON.stringify({ title: 'Hello' })]
      );
      const [log] = await query<{ id: number }>(
        `INSERT INTO notification_logs (notification_id, device_token_id, status, delivered_at)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [notification.id, deviceId, status, deliveredAt]
      );
      return log.id;
    };
    const getLog = async (id: number) =>
      (await query('SELECT * FROM notification_logs WHERE id = $1', [id]))[0];

    beforeAll(async () => {
      ({ deviceId } = await register(uniq('track')));
    });

    it('records the first click with its action, marks read and promotes SENT to DELIVERED', async () => {
      const logId = await createLog('SENT');

      const res = await api(t, 'post', '/sdk/track-event', null, {
        logId,
        event: 'CLICKED',
        action: 'open',
      });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true, message: 'Event tracked' });

      const first = await getLog(logId);
      expect(first.status).toBe('DELIVERED');
      expect(first.delivered_at).not.toBeNull();
      expect(first.clicked_at).not.toBeNull();
      expect(first.clicked_action).toBe('open');
      expect(first.read_at).not.toBeNull();

      // A second click keeps the first click time and action.
      await api(t, 'post', '/sdk/track-event', null, {
        logId: String(logId),
        event: 'CLICKED',
        action: 'later',
      }).expect(200);
      const second = await getLog(logId);
      expect(second.clicked_action).toBe('open');
      expect(second.clicked_at.getTime()).toBe(first.clicked_at.getTime());
      expect(second.read_at.getTime()).toBe(first.read_at.getTime());
      expect(second.delivered_at.getTime()).toBe(first.delivered_at.getTime());
    });

    it('promotes PENDING, keeps an earlier delivered_at and never changes FAILED', async () => {
      const pending = await createLog('PENDING');
      await api(t, 'post', '/sdk/track-event', null, { logId: pending, event: 'CLICKED' }).expect(
        200
      );
      const pendingLog = await getLog(pending);
      expect(pendingLog.status).toBe('DELIVERED');
      expect(pendingLog.clicked_action).toBeNull();

      const deliveredAt = new Date('2026-01-01T00:00:00Z');
      const delivered = await createLog('DELIVERED', deliveredAt);
      const before = (await getLog(delivered)).delivered_at.getTime();
      await api(t, 'post', '/sdk/track-event', null, { logId: delivered, event: 'CLICKED' }).expect(
        200
      );
      const deliveredLog = await getLog(delivered);
      expect(deliveredLog.status).toBe('DELIVERED');
      expect(deliveredLog.delivered_at.getTime()).toBe(before);
      expect(deliveredLog.clicked_at).not.toBeNull();

      const failed = await createLog('FAILED');
      await api(t, 'post', '/sdk/track-event', null, { logId: failed, event: 'CLICKED' }).expect(
        200
      );
      const failedLog = await getLog(failed);
      expect(failedLog.status).toBe('FAILED');
      expect(failedLog.delivered_at).toBeNull();
      expect(failedLog.clicked_at).not.toBeNull();
    });

    it('records the first dismiss only and does not touch the status', async () => {
      const logId = await createLog('SENT');
      await api(t, 'post', '/sdk/track-event', null, { logId, event: 'DISMISSED' }).expect(200);
      const first = await getLog(logId);
      expect(first.dismissed_at).not.toBeNull();
      expect(first.status).toBe('SENT');
      expect(first.clicked_at).toBeNull();
      expect(first.read_at).toBeNull();

      await new Promise((resolve) => setTimeout(resolve, 20));
      await api(t, 'post', '/sdk/track-event', null, { logId, event: 'DISMISSED' }).expect(200);
      const second = await getLog(logId);
      expect(second.dismissed_at.getTime()).toBe(first.dismissed_at.getTime());
    });

    it('keeps one click under concurrent receipts', async () => {
      const logId = await createLog('SENT');
      const actions = ['a1', 'a2', 'a3', 'a4', 'a5'];
      const results = await Promise.all(
        actions.map((action) =>
          api(t, 'post', '/sdk/track-event', null, { logId, event: 'CLICKED', action })
        )
      );
      expect(results.every((r) => r.status === 200)).toBe(true);
      const log = await getLog(logId);
      expect(actions).toContain(log.clicked_action);
      expect(log.status).toBe('DELIVERED');
    });

    it('accepts an unknown log id like /sdk/track', async () => {
      const res = await api(t, 'post', '/sdk/track-event', null, {
        logId: 2147483000,
        event: 'CLICKED',
      });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it.each([
      ['missing logId', { event: 'CLICKED' }],
      ['missing event', { logId: 1 }],
      ['negative logId', { logId: -1, event: 'CLICKED' }],
      ['non-integer logId', { logId: 1.5, event: 'CLICKED' }],
      ['int4 overflow', { logId: 2147483648, event: 'CLICKED' }],
      ['unknown event', { logId: 1, event: 'OPENED' }],
      ['invalid action', { logId: 1, event: 'CLICKED', action: 'has space' }],
      ['too long action', { logId: 1, event: 'CLICKED', action: 'x'.repeat(65) }],
    ])('answers 400 common.validation-error for %s', async (_label, body) => {
      const res = await api(t, 'post', '/sdk/track-event', null, body);
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.errorCode).toBe('common.validation-error');
    });
  });
});
