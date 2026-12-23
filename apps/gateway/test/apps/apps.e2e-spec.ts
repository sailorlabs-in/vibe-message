import request from 'supertest';
import { AppsService } from '../../src/app/apps/services/apps.service';
import { DripService } from '../../src/app/drip/services/drip.service';
import { createTestApp, type TestApp } from '../utils/test-app';
import { superAdmin } from '../utils/users';

describe('App Management APIs (E2E)', () => {
  let t: TestApp;
  let token: string;
  let createdAppId: string;

  beforeAll(async () => {
    t = await createTestApp();

    const loginRes = await request(t.server).post('/api/auth/login').send({
      email: superAdmin().email,
      password: superAdmin().password,
    });
    token = loginRes.body.data.token;
  });

  afterAll(async () => {
    await t.close();
  });

  it('POST /api/apps - should create a new application', async () => {
    const res = await request(t.server)
      .post('/api/apps')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'E2E Test Mobile App',
        description: 'Test application for automated verification',
      });

    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    expect(res.body.data.public_app_id).toBeDefined();
    expect(res.body.data.public_key).toBeDefined();
    expect(res.body.data.secret_key).toBeDefined();

    createdAppId = res.body.data.public_app_id;
  });

  it('GET /api/apps - should list all apps owned by user', async () => {
    const res = await request(t.server).get('/api/apps').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.some((a: any) => a.public_app_id === createdAppId)).toBe(true);
  });

  it('GET /api/apps/:id - should get single app details', async () => {
    const res = await request(t.server)
      .get(`/api/apps/${createdAppId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.public_app_id).toBe(createdAppId);
    expect(res.body.data.name).toBe('E2E Test Mobile App');
  });

  it('PATCH /api/apps/:id - should update app details', async () => {
    const res = await request(t.server)
      .patch(`/api/apps/${createdAppId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Updated E2E Mobile App',
        description: 'Updated description',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.name).toBe('Updated E2E Mobile App');
  });

  it('POST /api/apps/:id/rotate-secret - should rotate credentials', async () => {
    const res = await request(t.server)
      .post(`/api/apps/${createdAppId}/rotate-secret`)
      .set('Authorization', `Bearer ${token}`);

    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    expect(res.body.data.secret_key).toBeDefined();
  });

  it('POST /api/apps/:id/members - should add a member to app', async () => {
    const randomSuffix = Math.floor(Math.random() * 100000);
    const memberEmail = `member_${randomSuffix}@example.com`;

    // Sign up a user first
    await request(t.server)
      .post('/api/auth/signup')
      .send({
        name: `Member ${randomSuffix}`,
        email: memberEmail,
        password: 'Password@123',
      });

    const res = await request(t.server)
      .post(`/api/apps/${createdAppId}/members`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        email: memberEmail,
        role: 'moderator',
      });

    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
  });

  it('GET /api/apps/:id/members - should list members', async () => {
    const res = await request(t.server)
      .get(`/api/apps/${createdAppId}/members`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('DELETE /api/apps/:id - should delete app', async () => {
    const res = await request(t.server)
      .delete(`/api/apps/${createdAppId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('covers system public app, warnings, member roles, subscribers, notifications, drip, limits and permissions', async () => {
    // Public internal app creds + user warnings
    const sysPublic = await request(t.server)
      .get('/api/apps/system/public')
      .set('Authorization', `Bearer ${token}`);
    expect(sysPublic.status).toBe(200);
    expect(sysPublic.body.data.public_app_id).toBeDefined();

    const warnings = await request(t.server)
      .get('/api/apps/user/warnings')
      .set('Authorization', `Bearer ${token}`);
    expect(warnings.status).toBe(200);
    expect(Array.isArray(warnings.body.data)).toBe(true);

    // Internal app is protected from update / rotate / delete
    const internalId = sysPublic.body.data.public_app_id;
    const updInt = await request(t.server)
      .patch(`/api/apps/${internalId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Hacked' });
    expect(updInt.status).toBe(403);
    const rotInt = await request(t.server)
      .post(`/api/apps/${internalId}/rotate-secret`)
      .set('Authorization', `Bearer ${token}`);
    expect(rotInt.status).toBe(403);
    const delInt = await request(t.server)
      .delete(`/api/apps/${internalId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delInt.status).toBe(403);

    // Missing app
    const missingApp = await request(t.server)
      .get('/api/apps/app_does_not_exist')
      .set('Authorization', `Bearer ${token}`);
    expect(missingApp.status).toBe(404);

    // Create owner (app_limit=1), viewer and outsider users
    const makeApproved = async (prefix: string) => {
      const email = `${prefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}@example.com`;
      const reg = await request(t.server)
        .post('/api/auth/signup')
        .send({ name: prefix, email, password: 'Password@123' });
      const id = reg.body.data.user.id;
      await request(t.server)
        .patch(`/api/admin/users/${id}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'APPROVED' });
      const login = await request(t.server)
        .post('/api/auth/login')
        .send({ email, password: 'Password@123' });
      return { id, email, token: login.body.data.token };
    };

    const owner = await makeApproved('appowner');
    const viewer = await makeApproved('appviewer');
    const outsider = await makeApproved('appoutsider');

    await request(t.server)
      .patch(`/api/admin/users/${owner.id}/app-limit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ appLimit: 1 });

    const created = await request(t.server)
      .post('/api/apps')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Owner App', description: 'Owned' });
    expect([200, 201]).toContain(created.status);
    const appId = created.body.data.public_app_id;
    const internalAppId = created.body.data.id;

    // App limit reached
    const overLimit = await request(t.server)
      .post('/api/apps')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Second App' });
    expect([400, 403]).toContain(overLimit.status);

    // Super admin listing by userId
    const byOwner = await request(t.server)
      .get(`/api/apps?userId=${owner.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(byOwner.body.data.some((a: any) => a.public_app_id === appId)).toBe(true);

    // Owner without retention permission cannot change retention_days
    const noRetention = await request(t.server)
      .patch(`/api/apps/${appId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ retention_days: 7 });
    expect(noRetention.status).toBe(403);

    // Grant retention permission & update
    await request(t.server)
      .patch(`/api/admin/users/${owner.id}/retention-permission`)
      .set('Authorization', `Bearer ${token}`)
      .send({ canManageRetention: true });
    const withRetention = await request(t.server)
      .patch(`/api/apps/${appId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ retention_days: 7, is_active: true });
    expect(withRetention.status).toBe(200);
    expect(withRetention.body.data.retention_days).toBe(7);

    // Outsider cannot read app
    const outsiderGet = await request(t.server)
      .get(`/api/apps/${appId}`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(outsiderGet.status).toBe(404);

    // Share member edge cases
    const missingUser = await request(t.server)
      .post(`/api/apps/${appId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'nobody@example.com', role: 'viewer' });
    expect(missingUser.status).toBe(404);

    const selfShare = await request(t.server)
      .post(`/api/apps/${appId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: owner.email, role: 'viewer' });
    expect(selfShare.status).toBe(400);

    const addViewer = await request(t.server)
      .post(`/api/apps/${appId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: viewer.email, role: 'viewer' });
    expect([200, 201]).toContain(addViewer.status);

    const dupShare = await request(t.server)
      .post(`/api/apps/${appId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: viewer.email, role: 'moderator' });
    expect(dupShare.status).toBe(400);

    // Viewer permissions enforced
    const vGet = await request(t.server)
      .get(`/api/apps/${appId}`)
      .set('Authorization', `Bearer ${viewer.token}`);
    expect(vGet.body.data.currentUserRole).toBe('viewer');

    expect(
      (
        await request(t.server)
          .patch(`/api/apps/${appId}`)
          .set('Authorization', `Bearer ${viewer.token}`)
          .send({ name: 'Nope' })
      ).status
    ).toBe(403);
    expect(
      (
        await request(t.server)
          .post(`/api/apps/${appId}/rotate-secret`)
          .set('Authorization', `Bearer ${viewer.token}`)
      ).status
    ).toBe(403);
    expect(
      (
        await request(t.server)
          .delete(`/api/apps/${appId}`)
          .set('Authorization', `Bearer ${viewer.token}`)
      ).status
    ).toBe(403);
    expect(
      (
        await request(t.server)
          .post(`/api/apps/${appId}/push`)
          .set('Authorization', `Bearer ${viewer.token}`)
          .send({ notification: { title: 'Nope' } })
      ).status
    ).toBe(403);
    expect(
      (
        await request(t.server)
          .delete(`/api/apps/${appId}/notifications`)
          .set('Authorization', `Bearer ${viewer.token}`)
      ).status
    ).toBe(403);
    expect(
      (
        await request(t.server)
          .delete(`/api/apps/${appId}/subscribers`)
          .set('Authorization', `Bearer ${viewer.token}`)
      ).status
    ).toBe(403);
    expect(
      (
        await request(t.server)
          .post(`/api/apps/${appId}/drip-campaign`)
          .set('Authorization', `Bearer ${viewer.token}`)
          .send({ name: 'Nope', steps: [] })
      ).status
    ).toBe(403);

    // Update & remove member + not found cases
    const updMember = await request(t.server)
      .patch(`/api/apps/${appId}/members/${viewer.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ role: 'moderator' });
    expect(updMember.status).toBe(200);

    const updMissingMember = await request(t.server)
      .patch(`/api/apps/${appId}/members/999999`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ role: 'viewer' });
    expect(updMissingMember.status).toBe(404);

    const delMember = await request(t.server)
      .delete(`/api/apps/${appId}/members/${viewer.id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(delMember.status).toBe(200);

    const delMissingMember = await request(t.server)
      .delete(`/api/apps/${appId}/members/${viewer.id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(delMissingMember.status).toBe(404);

    // Subscribers
    const subs = await request(t.server)
      .get(`/api/apps/${appId}/subscribers`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(subs.status).toBe(200);
    const clrSubs = await request(t.server)
      .delete(`/api/apps/${appId}/subscribers`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(clrSubs.status).toBe(200);

    // Push, notifications history, scheduled, preview-payload, logs, delete one & clear all
    const pushRes = await request(t.server)
      .post(`/api/apps/${appId}/push`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        notification: { title: 'Hello', body: 'Direct push' },
        targets: { externalUserIds: ['u1'] },
      });
    expect([200, 201]).toContain(pushRes.status);
    const notifId = pushRes.body.data.notificationId;

    const history = await request(t.server)
      .get(`/api/apps/${appId}/notifications`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(history.status).toBe(200);
    expect(history.body.data.some((n: any) => n.id === notifId)).toBe(true);

    const sched = await request(t.server)
      .get(`/api/apps/${appId}/notifications?scheduled=true`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(sched.status).toBe(200);

    const preview = await request(t.server)
      .get(`/api/apps/${appId}/notifications/${notifId}/preview-payload`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(preview.status).toBe(200);
    expect(preview.body.data.payload.title).toBe('Hello');

    const logs = await request(t.server)
      .get(`/api/apps/${appId}/notifications/${notifId}/logs`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(logs.status).toBe(200);

    const delNotif = await request(t.server)
      .delete(`/api/apps/${appId}/notifications/${notifId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(delNotif.status).toBe(200);

    const clearNotifs = await request(t.server)
      .delete(`/api/apps/${appId}/notifications`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(clearNotifs.status).toBe(200);

    // Drip campaign API + DripService.deactivateDripCampaign
    const emptyDrip = await request(t.server)
      .get(`/api/apps/${appId}/drip-campaign`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(emptyDrip.status).toBe(200);
    expect(emptyDrip.body.data).toBeNull();

    const saveDrip = await request(t.server)
      .post(`/api/apps/${appId}/drip-campaign`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        name: 'Onboarding',
        is_active: true,
        steps: [
          { dayDelay: 0, time: '09:00', title: 'Welcome', body: 'Step 1' },
          { dayDelay: 2, time: '18:30:00', title: 'Follow up', body: 'Step 2' },
        ],
      });
    expect([200, 201]).toContain(saveDrip.status);
    expect(saveDrip.body.data.steps).toHaveLength(2);

    const getDrip = await request(t.server)
      .get(`/api/apps/${appId}/drip-campaign`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(getDrip.status).toBe(200);
    expect(getDrip.body.data.name).toBe('Onboarding');

    const dripService = t.app.get(DripService);
    await expect(dripService.deactivateDripCampaign(internalAppId)).resolves.toBeUndefined();
    await expect(dripService.deactivateDripCampaign(internalAppId)).rejects.toThrow();

    // AppsService credential validation helpers
    const appsService = t.app.get(AppsService);
    const validServer = await appsService.validateAppCredentials(
      appId,
      created.body.data.secret_key
    );
    expect(validServer.id).toBe(internalAppId);
    await expect(appsService.validateAppCredentials(appId, 'wrong')).rejects.toThrow();

    const validSdk = await appsService.validateSdkCredentials(appId, created.body.data.public_key);
    expect(validSdk.id).toBe(internalAppId);
    await expect(appsService.validateSdkCredentials(appId, 'wrong')).rejects.toThrow();

    // Cleanup owner app
    await request(t.server)
      .delete(`/api/apps/${appId}`)
      .set('Authorization', `Bearer ${owner.token}`);
  });

  it('enforces member role validation, secret masking, cross-app log isolation, push validation, internal-app identity and drip DELETE', async () => {
    const makeApproved = async (prefix: string) => {
      const email = `${prefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}@example.com`;
      const reg = await request(t.server)
        .post('/api/auth/signup')
        .send({ name: prefix, email, password: 'Password@123' });
      const id = reg.body.data.user.id;
      await request(t.server)
        .patch(`/api/admin/users/${id}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'APPROVED' });
      const login = await request(t.server)
        .post('/api/auth/login')
        .send({ email, password: 'Password@123' });
      return { id, email, token: login.body.data.token };
    };

    const owner = await makeApproved('secowner');
    const viewer = await makeApproved('secviewer');

    const appA = (
      await request(t.server)
        .post('/api/apps')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'App A' })
    ).body.data;
    const appB = (
      await request(t.server)
        .post('/api/apps')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'App B' })
    ).body.data;

    // (e) invalid member roles rejected
    const badRole = await request(t.server)
      .post(`/api/apps/${appA.public_app_id}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: viewer.email, role: 'owner' });
    expect(badRole.status).toBe(400);

    await request(t.server)
      .post(`/api/apps/${appA.public_app_id}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: viewer.email, role: 'viewer' });

    const badPatchRole = await request(t.server)
      .patch(`/api/apps/${appA.public_app_id}/members/${viewer.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ role: 'owner' });
    expect(badPatchRole.status).toBe(400);

    // (d) viewer cannot see secret_key in list or detail
    const viewerList = await request(t.server)
      .get('/api/apps')
      .set('Authorization', `Bearer ${viewer.token}`);
    expect(viewerList.body.data[0].secret_key).toBe('');
    const viewerDetail = await request(t.server)
      .get(`/api/apps/${appA.public_app_id}`)
      .set('Authorization', `Bearer ${viewer.token}`);
    expect(viewerDetail.body.data.secret_key).toBe('');

    // (f) & (g) push validation and bad scheduledAt return 400 (not 500)
    const emptyPush = await request(t.server)
      .post(`/api/apps/${appA.public_app_id}/push`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({});
    expect(emptyPush.status).toBe(400);

    const badDate = await request(t.server)
      .post(`/api/apps/${appA.public_app_id}/push`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ notification: { title: 'Hi' }, scheduledAt: 'not-a-date' });
    expect(badDate.status).toBe(400);

    // (b) cross-app notification logs lookup returns 404
    const pushB = await request(t.server)
      .post(`/api/apps/${appB.public_app_id}/push`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ notification: { title: 'Secret B' } });
    const crossLogs = await request(t.server)
      .get(`/api/apps/${appA.public_app_id}/notifications/${pushB.body.data.notificationId}/logs`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(crossLogs.status).toBe(404);

    // (o) DELETE /api/apps/:id/drip-campaign deactivates campaign
    await request(t.server)
      .post(`/api/apps/${appA.public_app_id}/drip-campaign`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'To delete', is_active: true, steps: [] });
    const delDrip = await request(t.server)
      .delete(`/api/apps/${appA.public_app_id}/drip-campaign`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(delDrip.status).toBe(200);

    // A deactivated campaign is still returned, switched off, instead of disappearing.
    const afterDeactivate = await request(t.server)
      .get(`/api/apps/${appA.public_app_id}/drip-campaign`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(afterDeactivate.status).toBe(200);
    expect(afterDeactivate.body.data).toMatchObject({ name: 'To delete', is_active: false });

    // Re-saving a campaign keeps each device's sent history, so sent steps do not go out again.
    const step = { dayDelay: 0, time: '09:00', title: 'Welcome', body: 'Hi' };
    const firstSave = await request(t.server)
      .post(`/api/apps/${appA.public_app_id}/drip-campaign`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Onboarding', is_active: true, steps: [step] });
    expect(firstSave.status).toBe(201);
    const oldStepId: number = firstSave.body.data.steps[0].id;
    const [device] = await t.dataSource.query(
      `INSERT INTO device_tokens (app_id, external_user_id, subscription_json, timezone, is_active)
       VALUES ($1, 'drip-user', '{"endpoint":"https://push.example.com/drip"}', 'UTC', true)
       RETURNING id`,
      [appA.id]
    );
    await t.dataSource.query(
      'INSERT INTO drip_sent_logs (drip_step_id, device_token_id) VALUES ($1, $2)',
      [oldStepId, device.id]
    );
    const secondSave = await request(t.server)
      .post(`/api/apps/${appA.public_app_id}/drip-campaign`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Onboarding', is_active: true, steps: [{ ...step, body: 'Hi again' }] });
    const newStepId: number = secondSave.body.data.steps[0].id;
    expect(newStepId).not.toBe(oldStepId);
    const carried = await t.dataSource.query(
      'SELECT 1 FROM drip_sent_logs WHERE drip_step_id = $1 AND device_token_id = $2',
      [newStepId, device.id]
    );
    expect(carried).toHaveLength(1);

    // (h) user app named "Admin Panel Notifications" is NOT locked
    const fakeInternal = (
      await request(t.server)
        .post('/api/apps')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Admin Panel Notifications', description: 'My own app' })
    ).body.data;
    const updFake = await request(t.server)
      .patch(`/api/apps/${fakeInternal.public_app_id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ description: 'Still editable' });
    expect(updFake.status).toBe(200);

    // Cleanup
    await request(t.server)
      .delete(`/api/apps/${fakeInternal.public_app_id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    await request(t.server)
      .delete(`/api/apps/${appA.public_app_id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    await request(t.server)
      .delete(`/api/apps/${appB.public_app_id}`)
      .set('Authorization', `Bearer ${owner.token}`);
  });
});
