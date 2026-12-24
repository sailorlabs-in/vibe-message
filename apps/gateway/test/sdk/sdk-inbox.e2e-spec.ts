import { createHmac, randomUUID } from 'crypto';

import { encryptNotificationPayload, encryptPayload } from '@vibe-message/common';
import { App, Notification, NotificationLog } from '@vibe-message/database';

import { api, data } from '../utils/http';
import { createTestApp, type TestApp } from '../utils/test-app';
import { loginSuperAdmin } from '../utils/users';

type LogStatus = NotificationLog['status'];

describe('SDK in-app inbox /sdk/inbox (E2E)', () => {
  let t: TestApp;
  let publicAppId: string;
  let publicKey: string;
  let secretKey: string;
  let appDbId: number;

  const suffix = randomUUID().slice(0, 8);
  const userA = `inbox_a_${suffix}`;
  const userB = `inbox_b_${suffix}`;
  const deviceIds: Record<'a1' | 'a2' | 'b1', number> = { a1: 0, a2: 0, b1: 0 };

  /** Notification ids by role, filled in beforeAll (in creation order). */
  const ids: Record<string, number> = {};

  const userHash = (externalUserId: string, key = secretKey) =>
    createHmac('sha256', key).update(externalUserId, 'utf8').digest('hex');

  /** Encrypted SDK body for the inbox routes (public key, like register-device). */
  const sdkBody = (fields: Record<string, unknown>, key = publicKey) => ({
    appId: publicAppId,
    payload: encryptPayload({ publicKey, ...fields }, key),
  });

  const inbox = (fields: Record<string, unknown>) =>
    api(t, 'post', '/sdk/inbox', null, sdkBody(fields));

  const markRead = (fields: Record<string, unknown>) =>
    api(t, 'post', '/sdk/inbox/read', null, sdkBody(fields));

  const asUser = (externalUserId: string) => ({
    externalUserId,
    userHash: userHash(externalUserId),
  });

  async function registerDevice(externalUserId: string): Promise<number> {
    const subscription = {
      endpoint: `https://fcm.googleapis.com/fcm/send/inbox-${randomUUID()}`,
      keys: { auth: 'kEwE1234567890abcdef', p256dh: 'BNcR1234567890abcdefghijklmnop' },
    };
    const res = await api(t, 'post', '/sdk/register-device', null, {
      appId: publicAppId,
      payload: encryptPayload(
        { publicKey, externalUserId, subscription, timezone: 'UTC' },
        publicKey
      ),
    });
    expect(res.status).toBe(201);
    return data(res).deviceId;
  }

  async function seedNotification(
    role: string,
    options: {
      payload?: Record<string, unknown>;
      isSilent?: boolean;
      cancelled?: boolean;
      logs: Array<{ device: keyof typeof deviceIds; status: LogStatus; clicked?: boolean }>;
    }
  ): Promise<void> {
    const notification = await t.dataSource.getRepository(Notification).save({
      app_id: appDbId,
      payload_json: encryptNotificationPayload(
        options.payload ?? { title: `Title ${role}`, body: `Body ${role}` }
      ),
      is_silent: options.isSilent ?? false,
      cancelled_at: options.cancelled ? new Date() : null,
      dispatched_at: new Date(),
    });
    ids[role] = notification.id;

    await t.dataSource.getRepository(NotificationLog).save(
      options.logs.map((log) => ({
        notification_id: notification.id,
        device_token_id: deviceIds[log.device],
        status: log.status,
        sent_at: log.status === 'SKIPPED' ? null : new Date(),
        error_message: log.status === 'SKIPPED' ? 'DEVICE_MUTED' : null,
        clicked_at: log.clicked ? new Date() : null,
      }))
    );
  }

  beforeAll(async () => {
    t = await createTestApp();
    const { token } = await loginSuperAdmin(t);

    const appRes = await api(t, 'post', '/apps', token, {
      name: 'Inbox Testing App',
      description: 'App for the SDK in-app inbox',
    });
    publicAppId = data(appRes).public_app_id;
    publicKey = data(appRes).public_key;
    secretKey = data(appRes).secret_key;
    appDbId = (
      await t.dataSource.getRepository(App).findOneByOrFail({ public_app_id: publicAppId })
    ).id;

    deviceIds.a1 = await registerDevice(userA);
    deviceIds.a2 = await registerDevice(userA);
    deviceIds.b1 = await registerDevice(userB);

    // Creation order = id order; the inbox lists newest (highest id) first.
    await seedNotification('twoDevices', {
      logs: [
        { device: 'a1', status: 'SENT' },
        { device: 'a2', status: 'DELIVERED' },
      ],
    });
    await seedNotification('rich', {
      payload: {
        title: 'Rich',
        body: 'Rich body',
        icon: 'https://example.com/i.png',
        image: 'https://example.com/big.png',
        click_action: 'https://example.com/open',
        data: { orderId: 7 },
        actions: [{ action: 'view', title: 'View' }],
        tag: 'orders',
      },
      logs: [{ device: 'a1', status: 'DELIVERED' }],
    });
    await seedNotification('silent', {
      isSilent: true,
      payload: { title: 'Silent', data: { x: 1 } },
      logs: [{ device: 'a1', status: 'SENT' }],
    });
    await seedNotification('cancelled', {
      cancelled: true,
      logs: [{ device: 'a1', status: 'SENT' }],
    });
    await seedNotification('onlySkipped', { logs: [{ device: 'a1', status: 'SKIPPED' }] });
    await seedNotification('otherUser', { logs: [{ device: 'b1', status: 'SENT' }] });
    await seedNotification('skippedAndSent', {
      logs: [
        { device: 'a1', status: 'SKIPPED' },
        { device: 'a2', status: 'FAILED' },
      ],
    });
    await seedNotification('clicked', {
      logs: [{ device: 'a2', status: 'DELIVERED', clicked: true }],
    });
  });

  afterAll(async () => {
    await t.close();
  });

  describe('POST /sdk/inbox', () => {
    it('lists the user notifications newest first, one item per notification', async () => {
      const res = await inbox(asUser(userA));

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const { items, unreadCount } = data(res);
      expect(items.map((i: any) => i.notificationId)).toEqual([
        ids.clicked,
        ids.skippedAndSent,
        ids.rich,
        ids.twoDevices,
      ]);
      expect(unreadCount).toBe(4);
    });

    it('excludes silent, cancelled, skipped-only and other users notifications', async () => {
      const { items } = data(await inbox(asUser(userA)));
      const listed = items.map((i: any) => i.notificationId);
      for (const role of ['silent', 'cancelled', 'onlySkipped', 'otherUser']) {
        expect(listed).not.toContain(ids[role]);
      }

      const other = data(await inbox(asUser(userB)));
      expect(other.items.map((i: any) => i.notificationId)).toEqual([ids.otherUser]);
      expect(other.unreadCount).toBe(1);
    });

    it('returns only the display fields of the payload, with read and click state', async () => {
      const { items } = data(await inbox(asUser(userA)));
      const rich = items.find((i: any) => i.notificationId === ids.rich);
      expect(rich).toEqual({
        notificationId: ids.rich,
        title: 'Rich',
        body: 'Rich body',
        icon: 'https://example.com/i.png',
        image: 'https://example.com/big.png',
        click_action: 'https://example.com/open',
        data: { orderId: 7 },
        createdAt: expect.any(String),
        readAt: null,
        clickedAt: null,
      });

      const clicked = items.find((i: any) => i.notificationId === ids.clicked);
      expect(clicked.clickedAt).toEqual(expect.any(String));
      expect(clicked.title).toBe('Title clicked');
    });

    it('paginates with limit and the before cursor', async () => {
      const first = data(await inbox({ ...asUser(userA), limit: 2 }));
      expect(first.items.map((i: any) => i.notificationId)).toEqual([
        ids.clicked,
        ids.skippedAndSent,
      ]);
      expect(first.unreadCount).toBe(4);

      const second = data(await inbox({ ...asUser(userA), limit: 2, before: ids.skippedAndSent }));
      expect(second.items.map((i: any) => i.notificationId)).toEqual([ids.rich, ids.twoDevices]);

      const third = data(await inbox({ ...asUser(userA), limit: 2, before: ids.twoDevices }));
      expect(third.items).toEqual([]);
    });

    it('accepts an upper-case user hash', async () => {
      const res = await inbox({ externalUserId: userA, userHash: userHash(userA).toUpperCase() });
      expect(res.status).toBe(200);
    });

    // Fields are built lazily: userHash() needs the secret key from beforeAll.
    it.each<[string, () => Record<string, unknown>]>([
      ['an empty hash', () => ({ externalUserId: userA, userHash: '' })],
      ['a missing hash', () => ({ externalUserId: userA })],
      ['a hash of another user', () => ({ externalUserId: userA, userHash: userHash(userB) })],
      [
        'a hash made with another key',
        () => ({ externalUserId: userA, userHash: userHash(userA, 'sk_wrong') }),
      ],
      ['a truncated hash', () => ({ externalUserId: userA, userHash: userHash(userA).slice(1) })],
      ['a non-string hash', () => ({ externalUserId: userA, userHash: 12345 })],
    ])('rejects %s with 401 inbox.invalid-user-hash', async (_label, fields) => {
      const res = await inbox(fields());
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.errorCode).toBe('inbox.invalid-user-hash');
    });

    it('rejects a wrong public key in the payload with 403', async () => {
      const res = await api(t, 'post', '/sdk/inbox', null, {
        appId: publicAppId,
        payload: encryptPayload({ ...asUser(userA), publicKey: 'pk_wrong' }, publicKey),
      });
      expect(res.status).toBe(403);
      expect(res.body.errorCode).toBe('app.invalid-sdk-credentials');
    });

    it('rejects a payload encrypted with another key with 400', async () => {
      const res = await api(t, 'post', '/sdk/inbox', null, sdkBody(asUser(userA), 'not-the-key'));
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe('payload.invalid-encryption');
    });

    it('rejects a missing payload and an unknown app', async () => {
      const missing = await api(t, 'post', '/sdk/inbox', null, { appId: publicAppId });
      expect(missing.status).toBe(400);
      expect(missing.body.errorCode).toBe('payload.required');

      const unknown = await api(t, 'post', '/sdk/inbox', null, {
        appId: 'app_does_not_exist',
        payload: encryptPayload(asUser(userA), publicKey),
      });
      expect(unknown.status).toBe(404);
    });

    it('requires externalUserId', async () => {
      const res = await inbox({ userHash: userHash(userA) });
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe('common.validation-error');
    });

    it.each([[0], [101], [1.5], ['10'], [-3]])('rejects limit %p with 400', async (limit) => {
      const res = await inbox({ ...asUser(userA), limit });
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe('common.validation-error');
    });

    it.each([[0], [-1], ['5'], [2.5]])('rejects before %p with 400', async (before) => {
      const res = await inbox({ ...asUser(userA), before });
      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe('common.validation-error');
    });

    it('accepts the maximum limit', async () => {
      const res = await inbox({ ...asUser(userA), limit: 100 });
      expect(res.status).toBe(200);
      expect(data(res).items).toHaveLength(4);
    });
  });

  describe('POST /sdk/inbox/read', () => {
    it('validates notificationIds', async () => {
      for (const notificationIds of [
        'all',
        [0],
        ['1'],
        Array.from({ length: 101 }, (_, i) => i + 1),
      ]) {
        const res = await markRead({ ...asUser(userA), notificationIds });
        expect(res.status).toBe(400);
        expect(res.body.errorCode).toBe('common.validation-error');
      }
    });

    it('rejects an invalid user hash', async () => {
      const res = await markRead({ externalUserId: userA, userHash: userHash(userB) });
      expect(res.status).toBe(401);
      expect(res.body.errorCode).toBe('inbox.invalid-user-hash');
    });

    it('an empty list marks nothing', async () => {
      const res = await markRead({ ...asUser(userA), notificationIds: [] });
      expect(res.status).toBe(200);
      expect(data(res)).toEqual({ unreadCount: 4 });
    });

    it('marks the given notifications read on every device of the user', async () => {
      const res = await markRead({
        ...asUser(userA),
        notificationIds: [ids.twoDevices, ids.rich],
      });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(data(res)).toEqual({ unreadCount: 2 });

      const logs = await t.dataSource
        .getRepository(NotificationLog)
        .findBy({ notification_id: ids.twoDevices });
      expect(logs).toHaveLength(2);
      expect(logs.every((log) => log.read_at !== null)).toBe(true);

      const { items, unreadCount } = data(await inbox(asUser(userA)));
      expect(unreadCount).toBe(2);
      const byId = new Map(items.map((i: any) => [i.notificationId, i]));
      expect((byId.get(ids.twoDevices) as any).readAt).toEqual(expect.any(String));
      expect((byId.get(ids.rich) as any).readAt).toEqual(expect.any(String));
      expect((byId.get(ids.clicked) as any).readAt).toBeNull();
    });

    it('cannot mark another user notifications read', async () => {
      const res = await markRead({ ...asUser(userA), notificationIds: [ids.otherUser] });
      expect(data(res)).toEqual({ unreadCount: 2 });
      expect(data(await inbox(asUser(userB))).unreadCount).toBe(1);
    });

    it('marks everything read when notificationIds is omitted', async () => {
      const res = await markRead(asUser(userA));
      expect(res.status).toBe(200);
      expect(data(res)).toEqual({ unreadCount: 0 });

      const { items, unreadCount } = data(await inbox(asUser(userA)));
      expect(unreadCount).toBe(0);
      expect(items.every((i: any) => i.readAt !== null)).toBe(true);

      // Other users are untouched.
      expect(data(await inbox(asUser(userB))).unreadCount).toBe(1);
    });
  });
});
