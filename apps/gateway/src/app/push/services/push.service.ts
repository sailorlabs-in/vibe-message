import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  decryptNotificationPayload,
  encryptNotificationPayload,
  isPayloadEncrypted,
} from '@vibe-message/common';
import { Notification, NotificationLog } from '@vibe-message/database';
import { PushJobs, QueueNames, type PushJobPayload } from '@vibe-message/queues';
import {
  ErrorCodes,
  NotificationLogStatus,
  type NotificationPayload,
  type PushDeliveryOptions,
  type PushTargets,
} from '@vibe-message/shared-constants';
import { Queue } from 'bullmq';
import { DataSource, Repository } from 'typeorm';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';

/** Delayed BullMQ jobs are used only for notifications due within this window. */
const SCHEDULE_QUEUE_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface SendPushResult {
  notificationId: number;
  sent: number;
  failed: number;
  queued?: boolean;
}

/** Optional extras of a send (SDK 1.2): topic / property targeting, delivery options, author. */
export interface SendPushExtras {
  topics?: PushTargets['topics'];
  properties?: PushTargets['properties'];
  options?: PushDeliveryOptions;
  /** Dashboard user who sent it (`notifications.created_by`). */
  createdBy?: number;
}

/** Counts per log status plus engagement, for one notification. */
export interface NotificationStats {
  total: number;
  pending: number;
  sent: number;
  delivered: number;
  failed: number;
  skipped: number;
  clicked: number;
  dismissed: number;
}

export type NotificationLifecycle = 'scheduled' | 'pending' | 'dispatched' | 'cancelled';

export interface NotificationStatusLog {
  logId: number;
  externalUserId: string;
  status: string;
  errorMessage: string | null;
  sentAt: Date | null;
  deliveredAt: Date | null;
  clickedAt: Date | null;
  clickedAction: string | null;
  dismissedAt: Date | null;
}

/** Body of `POST /push/status` (`data`). */
export interface NotificationStatusResult {
  notificationId: number;
  status: NotificationLifecycle;
  scheduledAt: Date | null;
  dispatchedAt: Date | null;
  cancelledAt: Date | null;
  stats: NotificationStats;
  logs?: NotificationStatusLog[];
}

export interface NotificationPayloadPreview {
  id: number;
  encrypted_payload: string;
  payload: NotificationPayload;
  is_encrypted: boolean;
}

/**
 * Producer side of push delivery: stores the (encrypted) notification and
 * queues a `deliver-push` job. The worker-service sends it to the devices.
 * Notifications scheduled more than 24h ahead are picked up by the worker's
 * minute scheduler instead.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    @InjectRepository(NotificationLog)
    private readonly notificationLogRepository: Repository<NotificationLog>,
    private readonly dataSource: DataSource,
    @InjectQueue(QueueNames.PUSH)
    private readonly pushQueue: Queue<PushJobPayload>
  ) {}

  async sendPushNotification(
    appId: number,
    notification: NotificationPayload,
    targetUserIds?: string[],
    scheduledAt?: Date | string,
    extra: SendPushExtras = {}
  ): Promise<SendPushResult> {
    if (!notification || typeof notification !== 'object') {
      throw CustomExceptionFactory.create(
        ErrorCodes.VALIDATION_ERROR,
        'notification payload is required'
      );
    }
    if (!notification.silent && (!notification.title || typeof notification.title !== 'string')) {
      throw CustomExceptionFactory.create(
        ErrorCodes.VALIDATION_ERROR,
        'notification.title is required for non-silent notifications'
      );
    }

    let parsedScheduledAt: Date | null = null;
    if (scheduledAt !== undefined && scheduledAt !== null && scheduledAt !== '') {
      const date = new Date(scheduledAt);
      if (Number.isNaN(date.getTime())) {
        throw CustomExceptionFactory.create(
          ErrorCodes.VALIDATION_ERROR,
          'scheduledAt must be a valid ISO date string'
        );
      }
      parsedScheduledAt = date;
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const newNotification = this.notificationRepository.create({
        app_id: appId,
        payload_json: encryptNotificationPayload(notification),
        is_silent: notification.silent || false,
        scheduled_at: parsedScheduledAt,
        target_user_ids: targetUserIds ? JSON.stringify(targetUserIds) : null,
        target_topics: extra.topics?.length ? JSON.stringify(extra.topics) : null,
        target_properties:
          extra.properties && Object.keys(extra.properties).length
            ? JSON.stringify(extra.properties)
            : null,
        options_json:
          extra.options && Object.keys(extra.options).length ? JSON.stringify(extra.options) : null,
        created_by: extra.createdBy ?? null,
      });

      const savedNotification = await queryRunner.manager.save(newNotification);
      await queryRunner.commitTransaction();

      const jobData: PushJobPayload = {
        notificationId: savedNotification.id,
        appId,
        targetUserIds,
      };

      if (parsedScheduledAt) {
        const delayMs = Math.max(0, parsedScheduledAt.getTime() - Date.now());
        // Due within 24h: also queue a delayed job for second-precision delivery
        if (delayMs > 0 && delayMs <= SCHEDULE_QUEUE_WINDOW_MS) {
          await this.pushQueue.add(PushJobs.DELIVER, jobData, {
            delay: delayMs,
            jobId: `scheduled-push-${savedNotification.id}`,
          });
          return { notificationId: savedNotification.id, sent: 0, failed: 0, queued: true };
        }
        return { notificationId: savedNotification.id, sent: 0, failed: 0, queued: false };
      }

      await this.pushQueue.add(PushJobs.DELIVER, jobData, {
        jobId: `push-${savedNotification.id}`,
      });

      return { notificationId: savedNotification.id, sent: 0, failed: 0, queued: true };
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Cancels a scheduled notification that has not been dispatched: sets `cancelled_at` and
   * removes its delayed job. Throws NOTIFICATION_NOT_FOUND / NOTIFICATION_NOT_CANCELLABLE.
   * CONTRACT STUB: implemented by the push agent.
   */
  async cancelScheduledNotification(_appId: number, _notificationId: number): Promise<void> {
    throw CustomExceptionFactory.create(ErrorCodes.INTERNAL_ERROR, 'Not implemented yet');
  }

  /**
   * Lifecycle, stats and optionally per-device logs of one notification of the app.
   * Throws NOTIFICATION_NOT_FOUND. CONTRACT STUB: implemented by the push agent.
   */
  async getNotificationStatus(
    _appId: number,
    _notificationId: number,
    _includeLogs = false
  ): Promise<NotificationStatusResult> {
    throw CustomExceptionFactory.create(ErrorCodes.INTERNAL_ERROR, 'Not implemented yet');
  }

  async getNotificationLogs(appId: number, notificationId: number): Promise<NotificationLog[]> {
    const notification = await this.notificationRepository.findOne({
      where: { id: notificationId, app_id: appId },
      select: ['id'],
    });
    if (!notification) {
      throw CustomExceptionFactory.create(ErrorCodes.NOTIFICATION_NOT_FOUND);
    }

    return this.notificationLogRepository.find({
      where: { notification_id: notificationId },
      relations: ['device_token'],
      order: { sent_at: 'DESC' },
    });
  }

  /** Sent notifications (newest first), or future scheduled ones (soonest first). */
  async getAppNotifications(appId: number, limit = 50, scheduled = false): Promise<Notification[]> {
    const now = new Date();
    const qb = this.notificationRepository
      .createQueryBuilder('n')
      .where('n.app_id = :appId', { appId });

    if (scheduled) {
      return qb
        .andWhere('n.scheduled_at IS NOT NULL')
        .andWhere('n.scheduled_at > :now', { now })
        .orderBy('n.scheduled_at', 'ASC')
        .take(limit)
        .getMany();
    }
    return qb
      .andWhere('(n.scheduled_at IS NULL OR n.scheduled_at <= :now)', { now })
      .orderBy('n.created_at', 'DESC')
      .take(limit)
      .getMany();
  }

  async deleteNotification(appId: number, notificationId: number): Promise<void> {
    await this.notificationRepository.delete({ app_id: appId, id: notificationId });
  }

  async clearAppNotifications(appId: number): Promise<void> {
    await this.notificationRepository.delete({ app_id: appId });
  }

  /** Delivery receipt reported by the service worker (POST /sdk/track). */
  async updateLogStatus(
    logId: number,
    status: 'DELIVERED' | 'FAILED',
    errorMessage?: string
  ): Promise<void> {
    const updateData: Partial<NotificationLog> = {
      status,
      error_message: errorMessage || null,
    };
    if (status === NotificationLogStatus.DELIVERED) {
      updateData.delivered_at = new Date();
    }
    await this.notificationLogRepository.update(logId, updateData);
  }

  async getNotificationPayloadPreview(
    appId: number,
    notificationId: number
  ): Promise<NotificationPayloadPreview> {
    const notification = await this.notificationRepository.findOne({
      where: { id: notificationId, app_id: appId },
    });
    if (!notification) {
      throw CustomExceptionFactory.create(ErrorCodes.NOTIFICATION_NOT_FOUND);
    }

    const rawPayload = notification.payload_json;
    return {
      id: notification.id,
      encrypted_payload: rawPayload,
      payload: decryptNotificationPayload(rawPayload),
      is_encrypted: isPayloadEncrypted(rawPayload),
    };
  }

  /** Boot-time migration: encrypts notifications stored as plaintext by old versions. */
  async ensureNotificationsEncrypted(): Promise<number> {
    try {
      const notifications = await this.notificationRepository.find();
      let updatedCount = 0;
      for (const notif of notifications) {
        if (!isPayloadEncrypted(notif.payload_json)) {
          await this.notificationRepository.update(notif.id, {
            payload_json: encryptNotificationPayload(notif.payload_json),
          });
          updatedCount++;
        }
      }
      if (updatedCount > 0) {
        this.logger.log(
          `🔐 Confidentiality Migration: Encrypted ${updatedCount} existing plaintext notification(s) in database.`
        );
      }
      return updatedCount;
    } catch (error) {
      this.logger.error(
        `⚠️ Failed to migrate notifications to encrypted format: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
      return 0;
    }
  }
}
