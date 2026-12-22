import { decryptNotificationPayload } from '@vibe-message/common';
import { DeviceToken, Notification, NotificationLog } from '@vibe-message/database';
import type { NotificationPayload, PushSubscription } from '@vibe-message/shared-constants';
import { WebPushService } from '@vibe-message/web-push';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import {
  PUSH_RETRY_CONFIG,
  getRetryDelay,
  isRetryableError,
  sleep,
} from '../utils/push-retry.util';

export interface PushDeliveryResult {
  sent: number;
  failed: number;
}

/**
 * Delivers one stored notification to every matching active device of an app,
 * writing a notification log per device. Ported from the old server's
 * `PushService.executePushDelivery`.
 */
@Injectable()
export class PushDeliveryService {
  private readonly logger = new Logger(PushDeliveryService.name);

  constructor(
    @InjectRepository(NotificationLog)
    private readonly notificationLogRepository: Repository<NotificationLog>,
    private readonly dataSource: DataSource,
    private readonly webPushService: WebPushService
  ) {}

  private async sendToDevice(
    subscription: PushSubscription,
    payload: string,
    attempt = 0
  ): Promise<void> {
    try {
      await this.webPushService.sendNotification(subscription, payload);
    } catch (error: any) {
      if (isRetryableError(error) && attempt < PUSH_RETRY_CONFIG.maxRetries) {
        const delay = getRetryDelay(attempt);
        this.logger.warn(
          `Retrying push delivery (attempt ${attempt + 1}/${PUSH_RETRY_CONFIG.maxRetries}) in ${delay}ms...`
        );
        await sleep(delay);
        return this.sendToDevice(subscription, payload, attempt + 1);
      }
      throw error;
    }
  }

  async executePushDelivery(
    notificationId: number,
    appId: number,
    targetUserIds?: string[]
  ): Promise<PushDeliveryResult> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const savedNotification = await queryRunner.manager.findOne(Notification, {
        where: { id: notificationId },
      });

      if (!savedNotification) {
        this.logger.error(`Notification ${notificationId} not found in DB`);
        await queryRunner.commitTransaction();
        return { sent: 0, failed: 0 };
      }

      // If scheduled, ensure it hasn't already been dispatched by another process/worker
      if (savedNotification.scheduled_at && savedNotification.dispatched_at) {
        await queryRunner.commitTransaction();
        return { sent: 0, failed: 0 };
      }

      if (!savedNotification.dispatched_at) {
        await queryRunner.manager.update(Notification, savedNotification.id, {
          dispatched_at: new Date(),
        });
      }

      const notification: NotificationPayload = decryptNotificationPayload(
        savedNotification.payload_json
      );

      const queryBuilder = queryRunner.manager
        .createQueryBuilder(DeviceToken, 'dt')
        .where('dt.app_id = :appId', { appId })
        .andWhere('dt.is_active = true');

      if (targetUserIds && targetUserIds.length > 0) {
        queryBuilder.andWhere('dt.external_user_id IN (:...targetUserIds)', {
          targetUserIds,
        });
      }

      const devices = await queryBuilder.getMany();

      if (devices.length === 0) {
        await queryRunner.commitTransaction();
        return { sent: 0, failed: 0 };
      }

      let sentCount = 0;
      let failedCount = 0;

      const sendPromises = devices.map(async (device) => {
        let savedLog: NotificationLog | null = null;
        try {
          const log = this.notificationLogRepository.create({
            notification_id: savedNotification.id,
            device_token_id: device.id,
            status: 'PENDING',
          });
          savedLog = await queryRunner.manager.save(log);

          const subscription = JSON.parse(device.subscription_json) as PushSubscription;

          // Inject the log ID as metadata into the payload so clients/SDK can report back
          const payloadWithMeta = {
            ...notification,
            notificationLogId: savedLog.id,
          };
          const payload = JSON.stringify(payloadWithMeta);

          await this.sendToDevice(subscription, payload);

          savedLog.status = 'SENT';
          savedLog.sent_at = new Date();
          await queryRunner.manager.save(savedLog);

          sentCount++;
        } catch (error: any) {
          const errorCategory =
            error.statusCode === 410
              ? 'SUBSCRIPTION_EXPIRED'
              : isRetryableError(error)
                ? 'TRANSIENT_ERROR'
                : 'PERMANENT_ERROR';
          const errorMessage = `${errorCategory}: ${error.message || 'Unknown error'}`;

          if (savedLog) {
            savedLog.status = 'FAILED';
            savedLog.error_message = errorMessage;
            savedLog.sent_at = new Date();
            await queryRunner.manager.save(savedLog);
          } else {
            const log = this.notificationLogRepository.create({
              notification_id: savedNotification.id,
              device_token_id: device.id,
              status: 'FAILED',
              error_message: errorMessage,
              sent_at: new Date(),
            });
            await queryRunner.manager.save(log);
          }

          failedCount++;

          if (error.statusCode === 410) {
            await queryRunner.manager.update(DeviceToken, device.id, {
              is_active: false,
            });
          }
        }
      });

      await Promise.all(sendPromises);
      await queryRunner.commitTransaction();

      return {
        sent: sentCount,
        failed: failedCount,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }
}
