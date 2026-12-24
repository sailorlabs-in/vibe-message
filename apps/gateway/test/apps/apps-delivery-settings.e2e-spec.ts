import { randomUUID } from 'crypto';

import { api, data } from '../utils/http';
import { createTestApp, type TestApp } from '../utils/test-app';
import { DEFAULT_PASSWORD, login, loginSuperAdmin, signup } from '../utils/users';

/**
 * SDK 1.2 dashboard routes: delivery settings (quiet hours, frequency cap), topics,
 * extended subscribers and notification rows, cancelling a scheduled push and the
 * extra fields of POST /apps/:id/push.
 */
describe('App delivery settings and SDK 1.2 dashboard routes (E2E)', () => {
  let t: TestApp;
  let adminToken: string;
  let ownerToken: string;
  let viewerToken: string;
  let moderatorToken: string;
  let ownerId: number;
  let moderatorId: number;
  let appPublicId: string;
  let appDbId: number;

  const makeApprovedUser = async (prefix: string) => {
    const created = await signup(t, { name: prefix });
    await api(t, 'patch', `/admin/users/${created.id}/status`, adminToken, {
      status: 'APPROVED',
    }).expect(200);
    const session = await login(t, { email: created.email, password: DEFAULT_PASSWORD });
    return { id: created.id, email: created.email, token: session.token };
  };

  const insertDevice = async (
    externalUserId: string,
    extra: { properties?: Record<string, unknown>; mutedUntil?: Date | null } = {}
  ): Promise<number> => {
    const endpoint = `https://fcm.googleapis.com/fcm/send/${randomUUID()}`;
    const rows = await t.dataSource.query(
      `INSERT INTO device_tokens (app_id, external_user_id, subscription_json, timezone, is_active, properties, muted_until)
       VALUES ($1, $2, $3, 'UTC', true, $4::jsonb, $5) RETURNING id`,
      [
        appDbId,
        externalUserId,
        JSON.stringify({ endpoint, keys: { p256dh: 'p', auth: 'a' } }),
        JSON.stringify(extra.properties ?? {}),
        extra.mutedUntil ?? null,
      ]
    );
    return rows[0].id as number;
  };

  const insertLog = (
    notificationId: number,
    deviceId: number,
    status: string,
    extra: { clicked?: boolean; dismissed?: boolean } = {}
  ) =>
    t.dataSource.query(
      `INSERT INTO notification_logs (notification_id, device_token_id, status, clicked_at, dismissed_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        notificationId,
        deviceId,
        status,
        extra.clicked ? new Date() : null,
        extra.dismissed ? new Date() : null,
      ]
    );

  beforeAll(async () => {
    t = await createTestApp();
    adminToken = (await loginSuperAdmin(t)).token;

    const owner = await makeApprovedUser('delivery-owner');
    const viewer = await makeApprovedUser('delivery-viewer');
    const moderator = await makeApprovedUser('delivery-moderator');
    ownerToken = owner.token;
    viewerToken = viewer.token;
    moderatorToken = moderator.token;
    ownerId = owner.id;
    moderatorId = moderator.id;

    const created = await api(t, 'post', '/apps', ownerToken, { name: 'Delivery App' });
    expect([200, 201]).toContain(created.status);
    appPublicId = data(created).public_app_id;
    appDbId = data(created).id;

    for (const [email, role] of [
      [viewer.email, 'viewer'],
      [moderator.email, 'moderator'],
    ]) {
      const shared = await api(t, 'post', `/apps/${appPublicId}/members`, ownerToken, {
        email,
        role,
      });
      expect([200, 201]).toContain(shared.status);
    }
  });

  afterAll(async () => {
    await t.close();
  });

  describe('PATCH /apps/:id delivery settings', () => {
    it('stores quiet hours and the frequency cap and returns them from GET /apps/:id', async () => {
      const res = await api(t, 'patch', `/apps/${appPublicId}`, ownerToken, {
        quiet_hours_start: '22:00',
        quiet_hours_end: '07:30',
        frequency_cap_per_day: 5,
      });
      expect(res.status).toBe(200);
      expect(data(res)).toMatchObject({
        quiet_hours_start: '22:00',
        quiet_hours_end: '07:30',
        frequency_cap_per_day: 5,
      });

      const got = await api(t, 'get', `/apps/${appPublicId}`, ownerToken).expect(200);
      expect(data(got)).toMatchObject({
        quiet_hours_start: '22:00',
        quiet_hours_end: '07:30',
        frequency_cap_per_day: 5,
      });
    });

    it('lets a moderator edit them and clears them with null', async () => {
      const res = await api(t, 'patch', `/apps/${appPublicId}`, moderatorToken, {
        frequency_cap_per_day: 100,
      });
      expect(res.status).toBe(200);
      expect(data(res).frequency_cap_per_day).toBe(100);
      // Untouched quiet hours stay as they were.
      expect(data(res).quiet_hours_start).toBe('22:00');

      const cleared = await api(t, 'patch', `/apps/${appPublicId}`, ownerToken, {
        quiet_hours_start: null,
        quiet_hours_end: null,
        frequency_cap_per_day: null,
      });
      expect(cleared.status).toBe(200);
      expect(data(cleared)).toMatchObject({
        quiet_hours_start: null,
        quiet_hours_end: null,
        frequency_cap_per_day: null,
      });
    });

    it('drops the cached app so SDK lookups see the new settings', async () => {
      const cacheKey = `vibe:app:public_id:${appPublicId}`;
      await t.redis.client.set(cacheKey, JSON.stringify({ public_app_id: appPublicId }));
      await api(t, 'patch', `/apps/${appPublicId}`, ownerToken, {
        frequency_cap_per_day: 3,
      }).expect(200);
      expect(await t.redis.client.get(cacheKey)).toBeNull();
    });

    it.each([
      [{ quiet_hours_start: '22:00' }, 'only one bound set'],
      [{ quiet_hours_start: '25:00', quiet_hours_end: '07:00' }, 'hour out of range'],
      [{ quiet_hours_start: '9:00', quiet_hours_end: '17:00' }, 'not zero padded'],
      [{ quiet_hours_start: '08:00', quiet_hours_end: '08:00' }, 'start equals end'],
      [{ quiet_hours_start: 800, quiet_hours_end: '09:00' }, 'not a string'],
      [{ frequency_cap_per_day: 0 }, 'cap below 1'],
      [{ frequency_cap_per_day: 101 }, 'cap above the maximum'],
      [{ frequency_cap_per_day: 2.5 }, 'cap not an integer'],
      [{ frequency_cap_per_day: '5' }, 'cap not a number'],
    ])('rejects %j (%s)', async (body, _label) => {
      const res = await api(t, 'patch', `/apps/${appPublicId}`, ownerToken, body);
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe('common.validation-error');
    });

    it('rejects viewers', async () => {
      const res = await api(t, 'patch', `/apps/${appPublicId}`, viewerToken, {
        frequency_cap_per_day: 10,
      });
      expect(res.status).toBe(403);
      const [row] = await t.dataSource.query(
        'SELECT frequency_cap_per_day FROM apps WHERE id = $1',
        [appDbId]
      );
      expect(row.frequency_cap_per_day).toBe(3);
    });
  });

  describe('topics and subscribers', () => {
    let deviceA: number;
    let deviceB: number;
    const mutedUntil = new Date(Date.now() + 3_600_000);

    beforeAll(async () => {
      deviceA = await insertDevice('sub-user-a', {
        properties: { plan: 'pro', beta: true },
        mutedUntil,
      });
      deviceB = await insertDevice('sub-user-b');
      for (const [deviceId, topic] of [
        [deviceA, 'news'],
        [deviceA, 'sports'],
        [deviceB, 'news'],
      ] as const) {
        await t.dataSource.query(
          'INSERT INTO device_topics (device_token_id, app_id, topic) VALUES ($1, $2, $3)',
          [deviceId, appDbId, topic]
        );
      }
    });

    it('GET /apps/:id/topics answers an array of { topic, deviceCount } for any member', async () => {
      const res = await api(t, 'get', `/apps/${appPublicId}/topics`, viewerToken);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(data(res))).toBe(true);
      for (const row of data<any[]>(res)) {
        expect(typeof row.topic).toBe('string');
        expect(typeof row.deviceCount).toBe('number');
      }
    });

    it('GET /apps/:id/topics counts the subscribed devices per topic', async () => {
      const res = await api(t, 'get', `/apps/${appPublicId}/topics`, ownerToken).expect(200);
      expect(data(res)).toEqual(
        expect.arrayContaining([
          { topic: 'news', deviceCount: 2 },
          { topic: 'sports', deviceCount: 1 },
        ])
      );
    });

    it('GET /apps/:id/topics hides other apps from outsiders', async () => {
      const outsider = await makeApprovedUser('delivery-outsider');
      const res = await api(t, 'get', `/apps/${appPublicId}/topics`, outsider.token);
      expect(res.status).toBe(404);
    });

    it('GET /apps/:id/subscribers rows carry properties, topics and muted_until', async () => {
      const res = await api(t, 'get', `/apps/${appPublicId}/subscribers`, viewerToken).expect(200);
      const rows = data<any[]>(res);
      const a = rows.find((r) => r.id === deviceA);
      const b = rows.find((r) => r.id === deviceB);
      expect(a).toMatchObject({
        external_user_id: 'sub-user-a',
        is_active: true,
        properties: { plan: 'pro', beta: true },
      });
      expect(a).toHaveProperty('platform');
      expect(a).toHaveProperty('created_at');
      expect(Array.isArray(a.topics)).toBe(true);
      expect(new Date(a.muted_until).getTime()).toBeGreaterThan(Date.now());
      expect(b).toMatchObject({ properties: {}, muted_until: null });
      expect(Array.isArray(b.topics)).toBe(true);
    });

    it('GET /apps/:id/subscribers lists the topics of each device', async () => {
      const res = await api(t, 'get', `/apps/${appPublicId}/subscribers`, ownerToken).expect(200);
      const rows = data<any[]>(res);
      expect([...rows.find((r) => r.id === deviceA).topics].sort()).toEqual(['news', 'sports']);
      expect(rows.find((r) => r.id === deviceB).topics).toEqual(['news']);
    });
  });

  describe('notification rows', () => {
    it('history rows carry stats from the logs and cancelled_at', async () => {
      const sent = await api(t, 'post', `/apps/${appPublicId}/push`, ownerToken, {
        notification: { title: 'Stats push', body: 'Counted' },
      });
      expect([200, 201]).toContain(sent.status);
      const notificationId = data(sent).notificationId as number;
      const empty = await api(t, 'post', `/apps/${appPublicId}/push`, ownerToken, {
        notification: { title: 'No logs' },
      });
      const emptyId = data(empty).notificationId as number;

      const devices = await Promise.all(
        ['s1', 's2', 's3', 's4', 's5', 's6'].map((u) => insertDevice(`stats-${u}`))
      );
      await insertLog(notificationId, devices[0], 'DELIVERED', { clicked: true });
      await insertLog(notificationId, devices[1], 'DELIVERED', { dismissed: true });
      await insertLog(notificationId, devices[2], 'SENT');
      await insertLog(notificationId, devices[3], 'FAILED');
      await insertLog(notificationId, devices[4], 'SKIPPED');
      await insertLog(notificationId, devices[5], 'PENDING');

      const res = await api(t, 'get', `/apps/${appPublicId}/notifications`, viewerToken).expect(
        200
      );
      const rows = data<any[]>(res);
      const row = rows.find((r) => r.id === notificationId);
      expect(row).toMatchObject({
        app_id: appDbId,
        cancelled_at: null,
        stats: {
          total: 6,
          pending: 1,
          sent: 1,
          delivered: 2,
          failed: 1,
          skipped: 1,
          clicked: 1,
          dismissed: 1,
        },
      });
      expect(row).toHaveProperty('payload_json');
      expect(row).toHaveProperty('created_at');
      expect(rows.find((r) => r.id === emptyId).stats).toEqual({
        total: 0,
        pending: 0,
        sent: 0,
        delivered: 0,
        failed: 0,
        skipped: 0,
        clicked: 0,
        dismissed: 0,
      });
    });

    it('scheduled rows carry stats and cancelled_at too', async () => {
      const scheduledAt = new Date(Date.now() + 3 * 86_400_000).toISOString();
      const sent = await api(t, 'post', `/apps/${appPublicId}/push`, ownerToken, {
        notification: { title: 'Later' },
        scheduledAt,
      });
      const notificationId = data(sent).notificationId as number;

      const res = await api(
        t,
        'get',
        `/apps/${appPublicId}/notifications?scheduled=true`,
        ownerToken
      ).expect(200);
      const row = data<any[]>(res).find((r) => r.id === notificationId);
      expect(row).toMatchObject({ cancelled_at: null, stats: { total: 0 } });
      expect(row).toHaveProperty('scheduled_at');
    });
  });

  describe('POST /apps/:id/notifications/:notificationId/cancel', () => {
    let scheduledId: number;

    beforeAll(async () => {
      const sent = await api(t, 'post', `/apps/${appPublicId}/push`, ownerToken, {
        notification: { title: 'To cancel' },
        scheduledAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
      });
      scheduledId = data(sent).notificationId as number;
    });

    it('rejects viewers', async () => {
      const res = await api(
        t,
        'post',
        `/apps/${appPublicId}/notifications/${scheduledId}/cancel`,
        viewerToken
      );
      expect(res.status).toBe(403);
      expect(res.body.errorCode).toBe('app.viewer-forbidden');
    });

    it('rejects a non-numeric notification id', async () => {
      const res = await api(t, 'post', `/apps/${appPublicId}/notifications/abc/cancel`, ownerToken);
      expect(res.status).toBe(400);
    });

    it('cancels a scheduled notification for a moderator', async () => {
      const res = await api(
        t,
        'post',
        `/apps/${appPublicId}/notifications/${scheduledId}/cancel`,
        moderatorToken
      );
      expect([200, 201]).toContain(res.status);
      expect(res.body).toEqual({
        success: true,
        data: { notificationId: scheduledId, cancelled: true },
      });
      const [row] = await t.dataSource.query(
        'SELECT cancelled_at FROM notifications WHERE id = $1',
        [scheduledId]
      );
      expect(row.cancelled_at).not.toBeNull();

      const list = await api(
        t,
        'get',
        `/apps/${appPublicId}/notifications?scheduled=true`,
        ownerToken
      ).expect(200);
      const listed = data<any[]>(list).find((r) => r.id === scheduledId);
      if (listed) {
        expect(listed.cancelled_at).not.toBeNull();
      }
    });

    it('refuses to cancel a notification that was not scheduled', async () => {
      const sent = await api(t, 'post', `/apps/${appPublicId}/push`, ownerToken, {
        notification: { title: 'Immediate' },
      });
      const res = await api(
        t,
        'post',
        `/apps/${appPublicId}/notifications/${data(sent).notificationId}/cancel`,
        ownerToken
      );
      expect(res.status).toBe(409);
      expect(res.body.errorCode).toBe('notification.not-cancellable');
    });
  });

  describe('POST /apps/:id/push SDK 1.2 fields', () => {
    it('accepts rich fields, topics, properties and options and stores them', async () => {
      const res = await api(t, 'post', `/apps/${appPublicId}/push`, moderatorToken, {
        notification: {
          title: 'Rich',
          body: 'With buttons',
          image: 'https://example.com/i.png',
          actions: [
            { action: 'open', title: 'Open', url: 'https://example.com/a' },
            { action: 'later', title: 'Later' },
          ],
          tag: 'promo',
          renotify: true,
          requireInteraction: true,
          vibrate: [200, 100, 200],
          timestamp: Date.now(),
        },
        targets: {
          externalUserIds: ['u1'],
          topics: ['news'],
          properties: { plan: ['pro', 'team'], beta: true },
        },
        options: { ttl: 3600, urgency: 'high', collapseKey: 'promo-1' },
      });
      expect([200, 201]).toContain(res.status);
      expect(res.body.success).toBe(true);
      const notificationId = data(res).notificationId as number;

      const [row] = await t.dataSource.query(
        `SELECT target_user_ids, target_topics, target_properties, options_json, created_by
         FROM notifications WHERE id = $1`,
        [notificationId]
      );
      expect(JSON.parse(row.target_user_ids)).toEqual(['u1']);
      expect(JSON.parse(row.target_topics)).toEqual(['news']);
      expect(JSON.parse(row.target_properties)).toEqual({ plan: ['pro', 'team'], beta: true });
      expect(JSON.parse(row.options_json)).toEqual({
        ttl: 3600,
        urgency: 'high',
        collapseKey: 'promo-1',
      });
      expect(row.created_by).toBe(moderatorId);

      const preview = await api(
        t,
        'get',
        `/apps/${appPublicId}/notifications/${notificationId}/preview-payload`,
        ownerToken
      ).expect(200);
      expect(data(preview).payload).toMatchObject({
        title: 'Rich',
        tag: 'promo',
        actions: [{ action: 'open' }, { action: 'later' }],
      });
    });

    it('records the owner as created_by on a plain push', async () => {
      const res = await api(t, 'post', `/apps/${appPublicId}/push`, ownerToken, {
        notification: { title: 'Plain' },
      });
      const [row] = await t.dataSource.query(
        'SELECT created_by, target_topics, target_properties, options_json FROM notifications WHERE id = $1',
        [data(res).notificationId]
      );
      expect(row).toEqual({
        created_by: ownerId,
        target_topics: null,
        target_properties: null,
        options_json: null,
      });
    });

    it.each([
      [{ targets: { topics: ['bad topic!'] } }, 'invalid topic'],
      [{ targets: { topics: 'news' } }, 'topics not an array'],
      [{ targets: { properties: { 'bad key!': 'x' } } }, 'invalid property key'],
      [{ targets: { properties: { plan: { nested: true } } } }, 'object property value'],
      [{ options: { ttl: -1 } }, 'negative ttl'],
      [{ options: { ttl: 2419201 } }, 'ttl above the maximum'],
      [{ options: { urgency: 'urgent' } }, 'unknown urgency'],
      [{ options: { collapseKey: 'has spaces' } }, 'invalid collapse key'],
      [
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
        'too many actions',
      ],
      [
        { notification: { title: 'x', actions: [{ action: 'bad id!', title: 'A' }] } },
        'bad action',
      ],
      [{ notification: { title: 'x', vibrate: ['long'] } }, 'vibrate not numbers'],
    ])('rejects %j (%s)', async (body, _label) => {
      const res = await api(t, 'post', `/apps/${appPublicId}/push`, ownerToken, {
        notification: { title: 'Invalid' },
        ...body,
      });
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe('common.validation-error');
    });
  });
});
