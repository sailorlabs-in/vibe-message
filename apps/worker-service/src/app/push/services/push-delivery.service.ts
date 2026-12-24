import { decryptNotificationPayload } from '@vibe-message/common';
import { App, DeviceToken, Notification, NotificationLog } from '@vibe-message/database';
import { PushJobs, QueueNames } from '@vibe-message/queues';
import type { PushJobPayload } from '@vibe-message/queues';
import { RedisService } from '@vibe-message/redis';
import {
  NotificationLogStatus,
  NotificationSkipReason,
  SdkRedisKeys,
} from '@vibe-message/shared-constants';
import type {
  DevicePropertyValue,
  NotificationPayload,
  PushDeliveryOptions,
  PushSubscription,
} from '@vibe-message/shared-constants';
import { WebPushService } from '@vibe-message/web-push';
import type { WebPushSendOptions } from '@vibe-message/web-push';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { DataSource, In, Repository } from 'typeorm';

import {
  PUSH_RETRY_CONFIG,
  getRetryDelay,
  isRetryableError,
  sleep,
} from '../utils/push-retry.util';
import { getLocalDate, getQuietHoursEnd } from '../utils/quiet-hours.util';

export interface PushDeliveryResult {
  sent: number;
  failed: number;
  /** Devices given a SKIPPED log (muted, frequency capped). Present only when > 0. */
  skipped?: number;
  /** Devices re-queued until their quiet hours end. Present only when > 0. */
  deferred?: number;
}

/** Frequency-cap counters outlive the local day they count (timezones span ±14 h). */
const FREQUENCY_CAP_TTL_SECONDS = 48 * 60 * 60;

/** Log statuses that mean a device is done for this notification (a job retry skips it). */
const FINISHED_LOG_STATUSES = [
  NotificationLogStatus.SENT,
  NotificationLogStatus.DELIVERED,
  NotificationLogStatus.SKIPPED,
];

type PropertyFilter = Record<string, DevicePropertyValue | DevicePropertyValue[] | null>;

const parseJson = <T>(raw: string | null | undefined): T | null => {
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

const parseTopics = (raw: string | null | undefined): string[] => {
  const topics = parseJson<unknown>(raw);
  return Array.isArray(topics)
    ? topics.filter((t): t is string => typeof t === 'string' && t.length > 0)
    : [];
};

const parsePropertyFilter = (raw: string | null | undefined): PropertyFilter => {
  const filter = parseJson<unknown>(raw);
  return filter && typeof filter === 'object' && !Array.isArray(filter)
    ? (filter as PropertyFilter)
    : {};
};

/** Maps stored `PushDeliveryOptions` to web-push request options (unset keys omitted). */
export const toWebPushOptions = (options: PushDeliveryOptions | null): WebPushSendOptions => {
  const result: WebPushSendOptions = {};
  if (!options) {
    return result;
  }
  if (typeof options.ttl === 'number' && Number.isFinite(options.ttl) && options.ttl >= 0) {
    result.TTL = Math.floor(options.ttl);
  }
  if (options.urgency) {
    result.urgency = options.urgency;
  }
  if (options.collapseKey) {
    result.topic = options.collapseKey;
  }
  return result;
};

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
    private readonly webPushService: WebPushService,
    private readonly redisService: RedisService,
    @InjectQueue(QueueNames.PUSH)
    private readonly pushQueue: Queue<PushJobPayload>
  ) {}

  private async sendToDevice(
    subscription: PushSubscription,
    payload: string,
    options: WebPushSendOptions,
    attempt = 0
  ): Promise<void> {
    try {
      await this.webPushService.sendNotification(subscription, payload, options);
    } catch (error: any) {
      if (isRetryableError(error) && attempt < PUSH_RETRY_CONFIG.maxRetries) {
        const delay = getRetryDelay(attempt);
        this.logger.warn(
          `Retrying push delivery (attempt ${attempt + 1}/${PUSH_RETRY_CONFIG.maxRetries}) in ${delay}ms...`
        );
        await sleep(delay);
        return this.sendToDevice(subscription, payload, options, attempt + 1);
      }
      throw error;
    }
  }

  async executePushDelivery(
    notificationId: number,
    appId: number,
    targetUserIds?: string[],
    fromScheduler = false,
    targetDeviceIds?: number[],
    deferred = false
  ): Promise<PushDeliveryResult> {
    const notificationRepo = this.dataSource.getRepository(Notification);
    const deviceRepo = this.dataSource.getRepository(DeviceToken);

    const savedNotification = await notificationRepo.findOne({ where: { id: notificationId } });
    if (!savedNotification) {
      this.logger.error(`Notification ${notificationId} not found in DB`);
      return { sent: 0, failed: 0 };
    }

    // 1. A cancelled notification is never sent (also covers deferred re-queues).
    if (savedNotification.cancelled_at) {
      this.logger.log(`Notification ${notificationId} was cancelled; skipping delivery`);
      return { sent: 0, failed: 0 };
    }

    // Skip already-dispatched scheduled pushes unless the minute scheduler just claimed
    // them, or this is the quiet-hours re-queue of a dispatched push.
    if (
      savedNotification.scheduled_at &&
      savedNotification.dispatched_at &&
      !fromScheduler &&
      !deferred
    ) {
      return { sent: 0, failed: 0 };
    }

    if (!savedNotification.dispatched_at) {
      await notificationRepo.update(savedNotification.id, { dispatched_at: new Date() });
    }

    const notification: NotificationPayload = decryptNotificationPayload(
      savedNotification.payload_json
    );
    const options = parseJson<PushDeliveryOptions>(savedNotification.options_json);
    const webPushOptions = toWebPushOptions(options);
    const isHighUrgency = options?.urgency === 'high';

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

    const targetTopics = parseTopics(savedNotification.target_topics);
    if (targetTopics.length > 0) {
      queryBuilder.andWhere(
        'EXISTS (SELECT 1 FROM device_topics t WHERE t.device_token_id = dt.id AND t.topic IN (:...targetTopics))',
        { targetTopics }
      );
    }

    // Every key must match; an array value means "any of". Keys are bound as
    // parameters, never interpolated into the SQL.
    Object.entries(parsePropertyFilter(savedNotification.target_properties)).forEach(
      ([key, value], index) => {
        const values = (Array.isArray(value) ? value : [value])
          .filter((v) => v !== null && v !== undefined && typeof v !== 'object')
          .map((v) => String(v));
        if (values.length === 0) {
          queryBuilder.andWhere('1 = 0');
          return;
        }
        queryBuilder.andWhere(`(dt.properties ->> :propKey${index}) IN (:...propValues${index})`, {
          [`propKey${index}`]: key,
          [`propValues${index}`]: values,
        });
      }
    );

    const devices = onePerSubscription(await queryBuilder.getMany());
    if (devices.length === 0) {
      return { sent: 0, failed: 0 };
    }

    // Avoid duplicate sends (and double-counted skips) when BullMQ retries the whole job.
    const existingDone = await this.notificationLogRepository.find({
      where: {
        notification_id: savedNotification.id,
        status: In(FINISHED_LOG_STATUSES),
      },
      select: ['device_token_id'],
    });
    const alreadyDone = new Set(existingDone.map((l) => l.device_token_id));

    // Quiet hours and the frequency cap never apply to high-urgency pushes.
    const app = isHighUrgency
      ? null
      : await this.dataSource.getRepository(App).findOne({
          where: { id: appId },
          select: ['id', 'quiet_hours_start', 'quiet_hours_end', 'frequency_cap_per_day'],
        });
    const quietHours =
      !deferred && app?.quiet_hours_start && app?.quiet_hours_end
        ? { start: app.quiet_hours_start, end: app.quiet_hours_end }
        : null;
    const frequencyCap =
      app?.frequency_cap_per_day && app.frequency_cap_per_day > 0
        ? app.frequency_cap_per_day
        : null;

    const now = new Date();
    let sentCount = 0;
    let failedCount = 0;
    let skippedCount = 0;
    const deferredByEnd = new Map<number, number[]>();

    const sendPromises = devices.map(async (device) => {
      if (alreadyDone.has(device.id)) {
        return;
      }

      // 2. Muted by the end user.
      if (device.muted_until && new Date(device.muted_until).getTime() > now.getTime()) {
        await this.saveSkippedLog(
          savedNotification.id,
          device.id,
          NotificationSkipReason.DEVICE_MUTED
        );
        skippedCount++;
        return;
      }

      // 3. Quiet hours in the device's timezone: no log now, re-queued at the end.
      if (quietHours) {
        const endsAt = getQuietHoursEnd(now, device.timezone, quietHours.start, quietHours.end);
        if (endsAt !== null) {
          const group = deferredByEnd.get(endsAt) ?? [];
          group.push(device.id);
          deferredByEnd.set(endsAt, group);
          return;
        }
      }

      // 4. Daily frequency cap (per device, per local day).
      if (frequencyCap !== null && (await this.isOverFrequencyCap(device, frequencyCap, now))) {
        await this.saveSkippedLog(
          savedNotification.id,
          device.id,
          NotificationSkipReason.FREQUENCY_CAPPED
        );
        skippedCount++;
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

        await this.sendToDevice(subscription, payload, webPushOptions);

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

    const deferredCount = await this.enqueueDeferred(savedNotification.id, appId, deferredByEnd);

    return {
      sent: sentCount,
      failed: failedCount,
      ...(skippedCount > 0 ? { skipped: skippedCount } : {}),
      ...(deferredCount > 0 ? { deferred: deferredCount } : {}),
    };
  }

  private async saveSkippedLog(
    notificationId: number,
    deviceId: number,
    reason: NotificationSkipReason
  ): Promise<void> {
    await this.notificationLogRepository.save(
      this.notificationLogRepository.create({
        notification_id: notificationId,
        device_token_id: deviceId,
        status: NotificationLogStatus.SKIPPED,
        error_message: reason,
      })
    );
  }

  /**
   * Counts this push against the device's daily cap (INCR on the local-day key, which
   * expires after 48 h). Fails open: a Redis error never blocks delivery.
   */
  private async isOverFrequencyCap(device: DeviceToken, cap: number, now: Date): Promise<boolean> {
    const key = SdkRedisKeys.frequencyCap(device.id, getLocalDate(now, device.timezone));
    try {
      const client = this.redisService.client;
      const count = await client.incr(key);
      if (count === 1) {
        await client.expire(key, FREQUENCY_CAP_TTL_SECONDS);
      }
      return count > cap;
    } catch (err) {
      this.logger.warn(
        `Frequency cap check failed for device ${device.id}: ${err instanceof Error ? err.message : err}`
      );
      return false;
    }
  }

  /**
   * Re-queues devices that were inside quiet hours, one delayed job per end instant.
   * The job id is deterministic so a retried job does not queue the same devices twice.
   */
  private async enqueueDeferred(
    notificationId: number,
    appId: number,
    deferredByEnd: Map<number, number[]>
  ): Promise<number> {
    let count = 0;
    for (const [endsAt, deviceIds] of deferredByEnd) {
      const ids = [...deviceIds].sort((a, b) => a - b);
      await this.pushQueue.add(
        PushJobs.DELIVER,
        { notificationId, appId, targetDeviceIds: ids, deferred: true },
        {
          delay: Math.max(0, endsAt - Date.now()),
          jobId: `deferred-push-${notificationId}-${endsAt}`,
        }
      );
      this.logger.log(
        `Deferred notification ${notificationId} for ${ids.length} device(s) until quiet hours end at ${new Date(endsAt).toISOString()}`
      );
      count += ids.length;
    }
    return count;
  }
}
