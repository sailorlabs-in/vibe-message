import { encryptNotificationPayload, generateAppId, generateSecretKey } from '@vibe-message/common';
import { App, CronJob, DeviceToken, Notification, User } from '@vibe-message/database';
import { randomUUID } from 'crypto';
import type { DataSource } from 'typeorm';

const tag = () => randomUUID().slice(0, 8);

export async function createOwner(ds: DataSource): Promise<User> {
  const repo = ds.getRepository(User);
  return repo.save(
    repo.create({
      name: `Owner ${tag()}`,
      email: `owner_${tag()}@example.com`,
      password_hash: 'not-a-real-hash',
      role: 'USER',
      status: 'APPROVED',
    } as Partial<User>)
  );
}

export async function createApp(ds: DataSource, owner: User): Promise<App> {
  const repo = ds.getRepository(App);
  return repo.save(
    repo.create({
      user_id: owner.id,
      name: `Worker App ${tag()}`,
      public_app_id: generateAppId(),
      public_key: generateSecretKey(),
      secret_key: generateSecretKey(),
    } as Partial<App>)
  );
}

export async function createDevice(
  ds: DataSource,
  app: App,
  externalUserId: string
): Promise<DeviceToken> {
  const repo = ds.getRepository(DeviceToken);
  return repo.save(
    repo.create({
      app_id: app.id,
      external_user_id: externalUserId,
      subscription_json: JSON.stringify({
        endpoint: `https://fcm.googleapis.com/fcm/send/e2e-${tag()}`,
        keys: { auth: 'kEwE1234567890abcdef', p256dh: 'BNcR1234567890abcdefghijklmnop' },
      }),
      is_active: true,
    } as Partial<DeviceToken>)
  );
}

export async function createNotification(
  ds: DataSource,
  app: App,
  payload: Record<string, unknown>
): Promise<Notification> {
  const repo = ds.getRepository(Notification);
  return repo.save(
    repo.create({
      app_id: app.id,
      payload_json: encryptNotificationPayload(payload as never),
      is_silent: false,
    } as Partial<Notification>)
  );
}

export async function createCronJob(
  ds: DataSource,
  owner: User,
  changes: Partial<CronJob>
): Promise<CronJob> {
  const repo = ds.getRepository(CronJob);
  return repo.save(
    repo.create({
      user_id: owner.id,
      title: `Cron ${tag()}`,
      method: 'GET',
      schedule: '0 0 * * *',
      is_enabled: true,
      notify_on_failure: false,
      ...changes,
    } as Partial<CronJob>)
  );
}
