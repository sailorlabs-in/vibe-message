import { encryptNotificationPayload } from '@vibe-message/common';
import { Notification } from '@vibe-message/database';
import { PushJobs, QueueNames } from '@vibe-message/queues';
import type { PushJobPayload } from '@vibe-message/queues';
import type { NotificationPayload } from '@vibe-message/shared-constants';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { DataSource, Repository } from 'typeorm';

export interface PushDispatchResult {
  notificationId: number;
  sent: number;
  failed: number;
  queued?: boolean;
}

/**
 * Stores an (encrypted) notification and enqueues its delivery. Same behaviour as
 * the old server's `PushService.sendPushNotification`; used by the drip scheduler.
 */
@Injectable()
export class PushDispatchService {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    private readonly dataSource: DataSource,
    @InjectQueue(QueueNames.PUSH)
    private readonly pushQueue: Queue<PushJobPayload>
  ) {}

  async sendPushNotification(
    appId: number,
    notification: NotificationPayload,
    targetUserIds?: string[],
    scheduledAt?: Date | string,
    targetDeviceIds?: number[]
  ): Promise<PushDispatchResult> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const newNotification = this.notificationRepository.create({
        app_id: appId,
        payload_json: encryptNotificationPayload(notification),
        is_silent: notification.silent || false,
        scheduled_at: scheduledAt ? new Date(scheduledAt) : null,
        target_user_ids: targetUserIds ? JSON.stringify(targetUserIds) : null,
      });

      const savedNotification = await queryRunner.manager.save(newNotification);
      await queryRunner.commitTransaction();

      if (scheduledAt) {
        const scheduledTime = new Date(scheduledAt).getTime();
        const delayMs = Math.max(0, scheduledTime - Date.now());
        // If scheduled within next 24 hours, also enqueue as delayed job for second-precision delivery
        if (delayMs > 0 && delayMs <= 24 * 60 * 60 * 1000) {
          await this.pushQueue.add(
            PushJobs.DELIVER,
            {
              notificationId: savedNotification.id,
              appId,
              targetUserIds,
            },
            {
              delay: delayMs,
              jobId: `scheduled-push-${savedNotification.id}`,
            }
          );
          return { notificationId: savedNotification.id, sent: 0, failed: 0, queued: true };
        }
        return { notificationId: savedNotification.id, sent: 0, failed: 0, queued: false };
      }

      await this.pushQueue.add(
        PushJobs.DELIVER,
        {
          notificationId: savedNotification.id,
          appId,
          targetUserIds,
          ...(targetDeviceIds?.length ? { targetDeviceIds } : {}),
        },
        {
          jobId: `push-${savedNotification.id}`,
        }
      );

      return {
        notificationId: savedNotification.id,
        sent: 0,
        failed: 0,
        queued: true,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }
}
