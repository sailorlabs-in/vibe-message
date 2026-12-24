import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeviceToken } from '@vibe-message/database';
import {
  ErrorCodes,
  SdkLimits,
  type DevicePropertyValue,
  type PushSubscription,
} from '@vibe-message/shared-constants';
import { In, Repository, type FindOptionsWhere } from 'typeorm';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';

/** Web Push subscriptions (device tokens) registered through the SDK. */
@Injectable()
export class DevicesService {
  constructor(
    @InjectRepository(DeviceToken)
    private readonly deviceTokenRepository: Repository<DeviceToken>
  ) {}

  /** Upserts a device by (app, external user, subscription endpoint) and re-activates it. */
  async registerDevice(
    appId: number,
    externalUserId: string,
    subscription: PushSubscription,
    timezone = 'UTC'
  ): Promise<DeviceToken> {
    const subscriptionJson = JSON.stringify(subscription);
    const endpoint = subscription.endpoint;

    const existingDevice = await this.deviceTokenRepository
      .createQueryBuilder('dt')
      .where('dt.app_id = :appId', { appId })
      .andWhere('dt.external_user_id = :externalUserId', { externalUserId })
      .andWhere("dt.subscription_json::jsonb->>'endpoint' = :endpoint", { endpoint })
      .getOne();

    if (existingDevice) {
      existingDevice.subscription_json = subscriptionJson;
      existingDevice.timezone = timezone;
      existingDevice.is_active = true;
      return this.deviceTokenRepository.save(existingDevice);
    }

    try {
      const newDevice = this.deviceTokenRepository.create({
        app_id: appId,
        external_user_id: externalUserId,
        subscription_json: subscriptionJson,
        timezone,
        drip_anchor_date: new Date(),
      });
      return await this.deviceTokenRepository.save(newDevice);
    } catch (error) {
      // Unique constraint (app_id, external_user_id, md5(subscription_json)) hit by a race
      if ((error as { code?: string }).code === '23505') {
        const conflictDevice = await this.deviceTokenRepository.findOne({
          where: { app_id: appId, external_user_id: externalUserId },
        });
        if (conflictDevice) {
          conflictDevice.timezone = timezone;
          conflictDevice.is_active = true;
          return this.deviceTokenRepository.save(conflictDevice);
        }
      }
      throw error;
    }
  }

  /** Deactivates one subscription (by endpoint) or every device of the external user. */
  async unregisterDevice(appId: number, externalUserId: string, endpoint?: string): Promise<void> {
    if (endpoint) {
      await this.deviceTokenRepository
        .createQueryBuilder()
        .update(DeviceToken)
        .set({ is_active: false })
        .where('app_id = :appId', { appId })
        .andWhere('external_user_id = :externalUserId', { externalUserId })
        .andWhere("subscription_json::jsonb->>'endpoint' = :endpoint", { endpoint })
        .execute();
    } else {
      await this.deviceTokenRepository.update(
        { app_id: appId, external_user_id: externalUserId },
        { is_active: false }
      );
    }
  }

  async unregisterAllDevicesForApp(appId: number): Promise<void> {
    await this.deviceTokenRepository.update({ app_id: appId }, { is_active: false });
  }

  async unregisterAllDevicesSystemWide(): Promise<void> {
    await this.deviceTokenRepository.update({ is_active: true }, { is_active: false });
  }

  async getDevicesByApp(appId: number, externalUserIds?: string[]): Promise<DeviceToken[]> {
    const where: FindOptionsWhere<DeviceToken> = { app_id: appId, is_active: true };
    if (externalUserIds && externalUserIds.length > 0) {
      where.external_user_id = In(externalUserIds);
    }
    return this.deviceTokenRepository.find({ where });
  }

  /**
   * Ids of the active devices a device-scoped SDK call applies to: one subscription of the
   * user (by endpoint) or all of them. Throws `device.not-found` when there is none.
   */
  async resolveUserDeviceIds(
    appId: number,
    externalUserId: string,
    endpoint?: string
  ): Promise<number[]> {
    const qb = this.deviceTokenRepository
      .createQueryBuilder('dt')
      .select('dt.id', 'id')
      .where('dt.app_id = :appId', { appId })
      .andWhere('dt.external_user_id = :externalUserId', { externalUserId })
      .andWhere('dt.is_active = true')
      .orderBy('dt.id', 'ASC');
    if (endpoint) {
      qb.andWhere("dt.subscription_json::jsonb->>'endpoint' = :endpoint", { endpoint });
    }
    const rows = await qb.getRawMany<{ id: number }>();
    if (rows.length === 0) {
      throw CustomExceptionFactory.create(ErrorCodes.DEVICE_NOT_FOUND);
    }
    return rows.map((row) => Number(row.id));
  }

  /**
   * Replaces the subscription of every active device of the app still on `oldEndpoint`
   * (browser rotated the push subscription). User, topics and properties are kept.
   * Returns the number of rows updated; throws `device.not-found` when none matched.
   */
  async refreshSubscription(
    appId: number,
    oldEndpoint: string,
    subscription: PushSubscription,
    timezone?: string
  ): Promise<number> {
    const qb = this.deviceTokenRepository
      .createQueryBuilder()
      .update(DeviceToken)
      .set(
        timezone
          ? { subscription_json: JSON.stringify(subscription), timezone }
          : { subscription_json: JSON.stringify(subscription) }
      )
      .where('app_id = :appId', { appId })
      .andWhere('is_active = true')
      .andWhere("subscription_json::jsonb->>'endpoint' = :oldEndpoint", { oldEndpoint });

    const result = await qb.execute();
    const updated = result.affected ?? 0;
    if (updated === 0) {
      throw CustomExceptionFactory.create(ErrorCodes.DEVICE_NOT_FOUND);
    }
    return updated;
  }

  /**
   * Merges `set` into the properties of the given devices and removes the `remove` keys,
   * or replaces them with `set` when `replace` is true. Fails (and changes nothing) when a
   * device would end up with more than `MAX_PROPERTIES_PER_DEVICE` keys. Returns the
   * resulting properties (combined over the devices, later device ids win on conflicts).
   */
  async updateProperties(
    deviceIds: number[],
    set: Record<string, DevicePropertyValue>,
    remove: string[],
    replace: boolean
  ): Promise<Record<string, DevicePropertyValue>> {
    return this.deviceTokenRepository.manager.transaction(async (manager) => {
      const qb = manager
        .createQueryBuilder()
        .update(DeviceToken)
        .set({
          properties: () =>
            replace
              ? 'CAST(:patch AS jsonb)'
              : '(properties || CAST(:patch AS jsonb)) - CAST(:remove AS text[])',
        })
        .where('id IN (:...deviceIds)', { deviceIds })
        .setParameters({ patch: JSON.stringify(set), remove })
        .returning(['id', 'properties']);

      const result = await qb.execute();
      const rows = (result.raw as { id: number; properties: Record<string, DevicePropertyValue> }[])
        .slice()
        .sort((a, b) => a.id - b.id);

      if (
        rows.some(
          (row) => Object.keys(row.properties ?? {}).length > SdkLimits.MAX_PROPERTIES_PER_DEVICE
        )
      ) {
        throw CustomExceptionFactory.create(
          ErrorCodes.VALIDATION_ERROR,
          `A device can have at most ${SdkLimits.MAX_PROPERTIES_PER_DEVICE} properties`
        );
      }

      return rows.reduce<Record<string, DevicePropertyValue>>(
        (combined, row) => ({ ...combined, ...(row.properties ?? {}) }),
        {}
      );
    });
  }

  /** Mutes the given devices until `until`, or unmutes them when it is null. */
  async setMutedUntil(deviceIds: number[], until: Date | null): Promise<Date | null> {
    await this.deviceTokenRepository
      .createQueryBuilder()
      .update(DeviceToken)
      .set({ muted_until: until })
      .where('id IN (:...deviceIds)', { deviceIds })
      .execute();
    return until;
  }

  async getDeviceById(deviceId: number): Promise<DeviceToken> {
    const device = await this.deviceTokenRepository.findOne({ where: { id: deviceId } });
    if (!device) {
      throw CustomExceptionFactory.create(ErrorCodes.DEVICE_NOT_FOUND);
    }
    return device;
  }
}
