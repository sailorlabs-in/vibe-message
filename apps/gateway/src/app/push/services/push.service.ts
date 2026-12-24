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
import { RedisService } from '@vibe-message/redis';
import {
  ErrorCodes,
  NotificationLogStatus,
  SdkLimits,
  SdkRedisKeys,
  type NotificationPayload,
  type PushDeliveryOptions,
  type PushTargets,
} from '@vibe-message/shared-constants';
import { Queue } from 'bullmq';
import { DataSource, Repository } from 'typeorm';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';

/** Delayed BullMQ jobs are used only for notifications due within this window. */
const SCHEDULE_QUEUE_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Value held under an idempotency key while the first request is still running. */
const IDEMPOTENCY_IN_FLIGHT = '__in_flight__';
/** The in-flight marker expires on its own if the gateway dies mid-request. */
const IDEMPOTENCY_IN_FLIGHT_TTL_SECONDS = 60;
/** How long a concurrent duplicate waits for the first request's result. */
const IDEMPOTENCY_WAIT_MS = 5000;
const IDEMPOTENCY_POLL_MS = 100;

/** `POST /push/status` returns at most this many per-device logs. */
const STATUS_MAX_LOGS = 1000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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
    private readonly pushQueue: Queue<PushJobPayload>,
    private readonly redisService: RedisService
  ) {}

  /**
   * Runs `run` at most once per `(appId, idempotencyKey)` for 24 h and returns
   * the stored result on replays. A concurrent duplicate waits briefly for the
   * first request; if it is still running, it gets `common.conflict` (409).
   * A failed run releases the key so the client can retry.
   */
  async runIdempotent<T>(
    appId: number,
    idempotencyKey: string | undefined,
    run: () => Promise<T>
  ): Promise<T> {
    if (!idempotencyKey) {
      return run();
    }
    const key = SdkRedisKeys.idempotency(appId, idempotencyKey);
    const redis = this.redisService.client;

    const acquired = await redis.set(
      key,
      IDEMPOTENCY_IN_FLIGHT,
      'EX',
      IDEMPOTENCY_IN_FLIGHT_TTL_SECONDS,
      'NX'
    );
    if (acquired !== 'OK') {
      return this.waitForIdempotentResult<T>(key);
    }

    let result: T;
    try {
      result = await run();
    } catch (error) {
      await redis.del(key).catch(() => undefined);
      throw error;
    }
    await redis
      .set(key, JSON.stringify(result), 'EX', SdkLimits.IDEMPOTENCY_TTL_SECONDS)
      .catch((err: unknown) =>
        this.logger.error(
          `Failed to store idempotency result: ${err instanceof Error ? err.message : String(err)}`
        )
      );
    return result;
  }

  private async waitForIdempotentResult<T>(key: string): Promise<T> {
    const deadline = Date.now() + IDEMPOTENCY_WAIT_MS;
    for (;;) {
      const stored = await this.redisService.client.get(key);
      if (stored && stored !== IDEMPOTENCY_IN_FLIGHT) {
        return JSON.parse(stored) as T;
      }
      if (!stored || Date.now() >= deadline) {
        // Gone (the first request failed) or still running: the client should retry.
        throw CustomExceptionFactory.create(
          ErrorCodes.CONFLICT,
          'A request with this idempotencyKey is still in progress; retry shortly'
        );
      }
      await sleep(IDEMPOTENCY_POLL_MS);
    }
  }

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
   * The conditional UPDATE makes a race with the worker's dispatch claim safe: whichever
   * sets its column first wins, and the worker skips cancelled notifications.
   */
  async cancelScheduledNotification(appId: number, notificationId: number): Promise<void> {
    const result = await this.notificationRepository
      .createQueryBuilder()
      .update(Notification)
      .set({ cancelled_at: new Date() })
      .where('id = :id AND app_id = :appId', { id: notificationId, appId })
      .andWhere('scheduled_at IS NOT NULL')
      .andWhere('dispatched_at IS NULL')
      .andWhere('cancelled_at IS NULL')
      .execute();

    if (!result.affected) {
      const exists = await this.notificationRepository.exists({
        where: { id: notificationId, app_id: appId },
      });
      throw CustomExceptionFactory.create(
        exists ? ErrorCodes.NOTIFICATION_NOT_CANCELLABLE : ErrorCodes.NOTIFICATION_NOT_FOUND
      );
    }

    try {
      const job = await this.pushQueue.getJob(`scheduled-push-${notificationId}`);
      if (job) {
        await job.remove();
      }
    } catch (error) {
      // An active (locked) job cannot be removed; the worker skips it because cancelled_at is set.
      this.logger.warn(
        `Could not remove the delayed job of notification ${notificationId}: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }

  /**
   * Lifecycle, stats and optionally per-device logs (at most 1000) of one notification
   * of the app. Throws NOTIFICATION_NOT_FOUND.
   */
  async getNotificationStatus(
    appId: number,
    notificationId: number,
    includeLogs = false
  ): Promise<NotificationStatusResult> {
    const notification = await this.notificationRepository.findOne({
      where: { id: notificationId, app_id: appId },
      select: ['id', 'scheduled_at', 'dispatched_at', 'cancelled_at'],
    });
    if (!notification) {
      throw CustomExceptionFactory.create(ErrorCodes.NOTIFICATION_NOT_FOUND);
    }

    const raw = await this.notificationLogRepository
      .createQueryBuilder('l')
      .select('COUNT(*)::int', 'total')
      .addSelect(`COUNT(*) FILTER (WHERE l.status = :pending)::int`, 'pending')
      .addSelect(`COUNT(*) FILTER (WHERE l.status = :sent)::int`, 'sent')
      .addSelect(`COUNT(*) FILTER (WHERE l.status = :delivered)::int`, 'delivered')
      .addSelect(`COUNT(*) FILTER (WHERE l.status = :failed)::int`, 'failed')
      .addSelect(`COUNT(*) FILTER (WHERE l.status = :skipped)::int`, 'skipped')
      .addSelect('COUNT(*) FILTER (WHERE l.clicked_at IS NOT NULL)::int', 'clicked')
      .addSelect('COUNT(*) FILTER (WHERE l.dismissed_at IS NOT NULL)::int', 'dismissed')
      .where('l.notification_id = :notificationId', { notificationId })
      .setParameters({
        pending: NotificationLogStatus.PENDING,
        sent: NotificationLogStatus.SENT,
        delivered: NotificationLogStatus.DELIVERED,
        failed: NotificationLogStatus.FAILED,
        skipped: NotificationLogStatus.SKIPPED,
      })
      .getRawOne<Record<keyof NotificationStats, number | string | null>>();

    const count = (key: keyof NotificationStats) => Number(raw?.[key] ?? 0);
    const stats: NotificationStats = {
      total: count('total'),
      pending: count('pending'),
      sent: count('sent'),
      delivered: count('delivered'),
      failed: count('failed'),
      skipped: count('skipped'),
      clicked: count('clicked'),
      dismissed: count('dismissed'),
    };

    let status: NotificationLifecycle;
    if (notification.cancelled_at) {
      status = 'cancelled';
    } else if (notification.dispatched_at) {
      status = 'dispatched';
    } else if (notification.scheduled_at && notification.scheduled_at.getTime() > Date.now()) {
      status = 'scheduled';
    } else {
      status = 'pending';
    }

    const result: NotificationStatusResult = {
      notificationId: notification.id,
      status,
      scheduledAt: notification.scheduled_at,
      dispatchedAt: notification.dispatched_at,
      cancelledAt: notification.cancelled_at,
      stats,
    };

    if (includeLogs) {
      const rows = await this.notificationLogRepository
        .createQueryBuilder('l')
        .leftJoin('l.device_token', 'dt')
        .select('l.id', 'logId')
        .addSelect('dt.external_user_id', 'externalUserId')
        .addSelect('l.status', 'status')
        .addSelect('l.error_message', 'errorMessage')
        .addSelect('l.sent_at', 'sentAt')
        .addSelect('l.delivered_at', 'deliveredAt')
        .addSelect('l.clicked_at', 'clickedAt')
        .addSelect('l.clicked_action', 'clickedAction')
        .addSelect('l.dismissed_at', 'dismissedAt')
        .where('l.notification_id = :notificationId', { notificationId })
        .orderBy('l.id', 'ASC')
        .limit(STATUS_MAX_LOGS)
        .getRawMany<NotificationStatusLog>();
      result.logs = rows.map((row) => ({ ...row, logId: Number(row.logId) }));
    }

    return result;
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
        .andWhere('n.cancelled_at IS NULL')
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
