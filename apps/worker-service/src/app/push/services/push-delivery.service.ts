import { decryptNotificationPayload } from '@vibe-message/common';
import { DeviceToken, Notification, NotificationLog } from '@vibe-message/database';
import type { NotificationPayload, PushSubscription } from '@vibe-message/shared-constants';
import { WebPushService } from '@vibe-message/web-push';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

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

const subscriptionEndpoint = (device: DeviceToken): string | null => {
  try {
    return (JSON.parse(device.subscription_json) as PushSubscription).endpoint || null;
  } catch {
    return null;
  }
};

/**
 * Keeps one device per push subscription endpoint. One browser can hold several
 * device rows (each account that signed in on it registers its own), and sending
 * to every row would show the same notification once per row. The most recently
 * registered row wins, so its log and receipt belong to the current user.
 */
export const onePerSubscription = (devices: DeviceToken[]): DeviceToken[] => {
  const byEndpoint = new Map<string, DeviceToken>();
  const unparsed: DeviceToken[] = [];
  const newer = (a: DeviceToken, b: DeviceToken) =>
    (a.updated_at?.getTime?.() ?? 0) - (b.updated_at?.getTime?.() ?? 0) || a.id - b.id;

  for (const device of devices) {
    const endpoint = subscriptionEndpoint(device);
    if (!endpoint) {
      unparsed.push(device);
      continue;
    }
    const kept = byEndpoint.get(endpoint);
    if (!kept || newer(device, kept) > 0) {
      byEndpoint.set(endpoint, device);
    }
  }
  return [...byEndpoint.values(), ...unparsed];
};

/**
 * Delivers one stored notification to every matching active device of an app,
 * writing a notification log per device immediately so early `/sdk/track`
 * receipts are never overwritten.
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
    targetUserIds?: string[],
    fromScheduler = false,
    targetDeviceIds?: number[]
  ): Promise<PushDeliveryResult> {
    const notificationRepo = this.dataSource.getRepository(Notification);
    const deviceRepo = this.dataSource.getRepository(DeviceToken);

    const savedNotification = await notificationRepo.findOne({ where: { id: notificationId } });
    if (!savedNotification) {
      this.logger.error(`Notification ${notificationId} not found in DB`);
      return { sent: 0, failed: 0 };
    }

    // Skip already-dispatched scheduled pushes unless the minute scheduler just claimed them.
    if (savedNotification.scheduled_at && savedNotification.dispatched_at && !fromScheduler) {
      return { sent: 0, failed: 0 };
    }

    if (!savedNotification.dispatched_at) {
      await notificationRepo.update(savedNotification.id, { dispatched_at: new Date() });
    }

    const notification: NotificationPayload = decryptNotificationPayload(
      savedNotification.payload_json
    );

    const queryBuilder = deviceRepo
      .createQueryBuilder('dt')
      .where('dt.app_id = :appId', { appId })
      .andWhere('dt.is_active = true');

    if (targetUserIds && targetUserIds.length > 0) {
      queryBuilder.andWhere('dt.external_user_id IN (:...targetUserIds)', {
        targetUserIds,
      });
    }

    if (targetDeviceIds && targetDeviceIds.length > 0) {
      queryBuilder.andWhere('dt.id IN (:...targetDeviceIds)', { targetDeviceIds });
    }

    const devices = onePerSubscription(await queryBuilder.getMany());
    if (devices.length === 0) {
      return { sent: 0, failed: 0 };
    }

    // Avoid duplicate sends when BullMQ retries the whole job.
    const existingSent = await this.notificationLogRepository.find({
      where: {
        notification_id: savedNotification.id,
        status: In(['SENT', 'DELIVERED']),
      },
      select: ['device_token_id'],
    });
    const alreadyDelivered = new Set(existingSent.map((l) => l.device_token_id));

    let sentCount = 0;
    let failedCount = 0;

    const sendPromises = devices.map(async (device) => {
      if (alreadyDelivered.has(device.id)) {
        return;
      }

      let savedLog: NotificationLog | null = null;
      try {
        // Persist PENDING log immediately so early /sdk/track updates land cleanly.
        const log = this.notificationLogRepository.create({
          notification_id: savedNotification.id,
          device_token_id: device.id,
          status: 'PENDING',
        });
        savedLog = await this.notificationLogRepository.save(log);

        const subscription = JSON.parse(device.subscription_json) as PushSubscription;

        // Inject the log ID as metadata into the payload so clients/SDK can report back
        const payload = JSON.stringify({
          ...notification,
          notificationLogId: savedLog.id,
        });

        await this.sendToDevice(subscription, payload);

        // Only advance PENDING → SENT so an early DELIVERED receipt is preserved.
        await this.notificationLogRepository
          .createQueryBuilder()
          .update(NotificationLog)
          .set({ status: 'SENT', sent_at: new Date() })
          .where('id = :id AND status = :pending', { id: savedLog.id, pending: 'PENDING' })
          .execute();

        sentCount++;
      } catch (error: any) {
        const isGone = error.statusCode === 410 || error.statusCode === 404;
        const errorCategory = isGone
          ? 'SUBSCRIPTION_EXPIRED'
          : isRetryableError(error)
            ? 'TRANSIENT_ERROR'
            : 'PERMANENT_ERROR';
        const errorMessage = `${errorCategory}: ${error.message || 'Unknown error'}`;

        if (savedLog) {
          await this.notificationLogRepository.update(savedLog.id, {
            status: 'FAILED',
            error_message: errorMessage,
            sent_at: new Date(),
          });
        } else {
          await this.notificationLogRepository.save(
            this.notificationLogRepository.create({
              notification_id: savedNotification.id,
              device_token_id: device.id,
              status: 'FAILED',
              error_message: errorMessage,
              sent_at: new Date(),
            })
          );
        }

        failedCount++;

        if (isGone) {
          await deviceRepo.update(device.id, { is_active: false });
        }
      }
    });

    await Promise.all(sendPromises);

    return {
      sent: sentCount,
      failed: failedCount,
    };
  }
}
