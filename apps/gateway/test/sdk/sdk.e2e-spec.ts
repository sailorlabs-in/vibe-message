import request from 'supertest';
import { createTestApp, type TestApp } from '../utils/test-app';
import { superAdmin } from '../utils/users';
import { encryptPayload } from '@vibe-message/common';
import { sessionCookie } from '../utils/http';
import { pw } from '../utils/crypto';

describe('SDK & Device Subscriber APIs (E2E)', () => {
  let t: TestApp;
  let token: string;
  let publicAppId: string;
  let publicKey: string;
  const testUserId = `subscriber_${Date.now()}`;
  const mockSubscription = {
    endpoint: `https://fcm.googleapis.com/fcm/send/test-token-${Date.now()}`,
    keys: {
      auth: 'kEwE1234567890abcdef',
      p256dh: 'BNcR1234567890abcdefghijklmnop',
    },
  };

  beforeAll(async () => {
    t = await createTestApp();

    const loginRes = await request(t.server)
      .post('/api/auth/login')
      .send({
        email: superAdmin().email,
        password: pw(superAdmin().password),
      });
    token = sessionCookie(loginRes);

    // Create an app for SDK tests
    const appRes = await request(t.server).post('/api/apps').set('Cookie', token).send({
      name: 'SDK Testing App',
      description: 'App for device registration and token verification',
    });
    publicAppId = appRes.body.data.public_app_id;
    publicKey = appRes.body.data.public_key;
  });

  afterAll(async () => {
    await t.close();
  });

  it('GET /api/sdk/vapid-public-key - should return public VAPID key', async () => {
    const res = await request(t.server).get('/api/sdk/vapid-public-key');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.publicKey).toBeDefined();
  });

  it('POST /api/sdk/register-device - should register a new device token with encrypted payload', async () => {
    const payloadData = {
      publicKey: publicKey,
      externalUserId: testUserId,
      subscription: mockSubscription,
      timezone: 'UTC',
    };
    const encryptedPayload = encryptPayload(payloadData, publicKey);

    const res = await request(t.server).post('/api/sdk/register-device').send({
      appId: publicAppId,
      payload: encryptedPayload,
    });

    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    expect(res.body.data.deviceId).toBeDefined();
  });

  it('GET /api/apps/:id/subscribers - should list registered devices for app', async () => {
    const res = await request(t.server)
      .get(`/api/apps/${publicAppId}/subscribers`)
      .set('Cookie', token);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.some((d: any) => d.external_user_id === testUserId)).toBe(true);
  });

  it('POST /api/sdk/track - should track push delivery / interaction', async () => {
    const res = await request(t.server).post('/api/sdk/track').send({
      logId: 1,
      status: 'DELIVERED',
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('POST /api/sdk/unregister-device - should unregister device token', async () => {
    const payloadData = {
      externalUserId: testUserId,
      endpoint: mockSubscription.endpoint,
    };
    const encryptedPayload = encryptPayload(payloadData, publicKey);

    const res = await request(t.server).post('/api/sdk/unregister-device').send({
      appId: publicAppId,
      payload: encryptedPayload,
    });

    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
  });

  it('POST /api/sdk/register-device - rejects invalid IANA timezone', async () => {
    const encryptedPayload = encryptPayload(
      {
        publicKey,
        externalUserId: `${testUserId}-badtz`,
        subscription: mockSubscription,
        timezone: 'Mars/Olympus_Mons',
      },
      publicKey
    );
    const res = await request(t.server).post('/api/sdk/register-device').send({
      appId: publicAppId,
      payload: encryptedPayload,
    });
    expect(res.status).toBe(400);
  });
});
