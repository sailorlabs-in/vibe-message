import request from 'supertest';
import { createTestApp, type TestApp } from '../utils/test-app';
import { superAdmin } from '../utils/users';
import { encryptPayload } from '@vibe-message/common';
import { sessionCookie } from '../utils/http';
import { pw } from '../utils/crypto';

describe('External Push SDK API /push/send (E2E)', () => {
  let t: TestApp;
  let token: string;
  let publicAppId: string;
  let secretKey: string;

  beforeAll(async () => {
    t = await createTestApp();

    const loginRes = await request(t.server)
      .post('/api/auth/login')
      .send({
        email: superAdmin().email,
        password: pw(superAdmin().password),
      });
    token = sessionCookie(loginRes);

    const appRes = await request(t.server).post('/api/apps').set('Cookie', token).send({
      name: 'External SDK Sender App',
      description: 'App for testing /push/send encrypted dispatch',
    });

    publicAppId = appRes.body.data.public_app_id;
    secretKey = appRes.body.data.secret_key;
  });

  afterAll(async () => {
    await t.close();
  });

  it('POST /api/push/send - should fail with bad payload encryption', async () => {
    const res = await request(t.server).post('/api/push/send').send({
      appId: publicAppId,
      payload: 'invalid-unencrypted-junk',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('POST /api/push/send - should decrypt payload symmetrically and enqueue notification', async () => {
    const unencryptedData = {
      notification: {
        title: 'Server-To-Server Push',
        body: 'Encrypted via Secret Key',
      },
      targets: {
        externalUserIds: ['user-101', 'user-102'],
      },
    };

    const encryptedPayload = encryptPayload(unencryptedData, secretKey);

    const res = await request(t.server).post('/api/push/send').send({
      appId: publicAppId,
      payload: encryptedPayload,
    });

    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    expect(res.body.data.notificationId).toBeDefined();
  });
});
