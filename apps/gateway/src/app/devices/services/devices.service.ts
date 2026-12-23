import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeviceToken } from '@vibe-message/database';
import { ErrorCodes, type PushSubscription } from '@vibe-message/shared-constants';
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

  async getDeviceById(deviceId: number): Promise<DeviceToken> {
    const device = await this.deviceTokenRepository.findOne({ where: { id: deviceId } });
    if (!device) {
      throw CustomExceptionFactory.create(ErrorCodes.DEVICE_NOT_FOUND);
    }
    return device;
  }
}
