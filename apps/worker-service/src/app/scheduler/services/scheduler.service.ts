import {
  App,
  DeviceToken,
  DripCampaign,
  DripSentLog,
  Notification,
  SystemSettings,
} from '@vibe-message/database';
import { PushJobs, QueueNames } from '@vibe-message/queues';
import type { PushJobPayload } from '@vibe-message/queues';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';

import { PushDispatchService } from '../../push/services/push-dispatch.service';

/**
 * Work behind the two system repeatable jobs: retention cleanup (midnight) and the
 * per-minute timezone scheduler (due scheduled notifications + drip campaign steps).
 * Ported from the old server's `CronService`; the SQL is unchanged.
 */
@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);

  constructor(
    private readonly pushDispatchService: PushDispatchService,
    @InjectRepository(SystemSettings)
    private readonly systemSettingsRepo: Repository<SystemSettings>,
    @InjectRepository(App)
    private readonly appRepo: Repository<App>,
    @InjectRepository(Notification)
    private readonly notificationRepo: Repository<Notification>,
    @InjectRepository(DeviceToken)
    private readonly deviceTokenRepo: Repository<DeviceToken>,
    @InjectRepository(DripCampaign)
    private readonly dripCampaignRepo: Repository<DripCampaign>,
    @InjectRepository(DripSentLog)
    private readonly dripSentLogRepo: Repository<DripSentLog>,
    @InjectQueue(QueueNames.PUSH)
    private readonly pushQueue: Queue<PushJobPayload>
  ) {}

  async handleCleanup(): Promise<void> {
    try {
      this.logger.log('[BullMQ Cron] Running daily notification cleanup job...');
      const settings = await this.systemSettingsRepo.findOne({
        where: { id: 1 },
      });
      const defaultRetention = settings?.default_retention_days ?? 14;

      const apps = await this.appRepo.find({
        select: ['id', 'retention_days'],
      });

      let deletedCount = 0;
      for (const app of apps) {
        const retentionDays = app.retention_days ?? defaultRetention;
        const deleteResult = await this.notificationRepo
          .createQueryBuilder()
          .delete()
          .where('app_id = :appId', { appId: app.id })
          .andWhere(`created_at < NOW() - INTERVAL '1 day' * :days`, {
            days: retentionDays,
          })
          // Never delete unsent future scheduled notifications.
          .andWhere('(scheduled_at IS NULL OR scheduled_at <= NOW())')
          .execute();
        deletedCount += deleteResult.affected || 0;
      }
      this.logger.log(
        `[BullMQ Cron] Cleanup complete. Deleted ${deletedCount} expired notifications.`
      );
    } catch (error) {
      this.logger.error('[BullMQ Cron] Error during notification cleanup:', error);
      throw error;
    }
  }

  async handleTimezoneScheduler(): Promise<void> {
    try {
      this.logger.debug('[BullMQ Cron] Timezone-aware scheduler tick started...');
      try {
        await this.runRegularScheduler();
      } catch (err) {
        this.logger.error('[BullMQ Cron] Regular scheduler error:', err);
      }

      try {
        await this.runDripScheduler();
      } catch (err) {
        this.logger.error('[BullMQ Cron] Drip scheduler error:', err);
      }
    } catch (error) {
      this.logger.error('[BullMQ Cron] Scheduler error:', error);
      throw error;
    }
  }

  private async runRegularScheduler(): Promise<void> {
    const now = new Date();
    const since = new Date(now.getTime() - 24 * 60 * 60 * 1000); // 24 hours ago

    // Only fetch scheduled notifications that have NOT yet been dispatched or cancelled
    const notifications = await this.notificationRepo
      .createQueryBuilder('n')
      .where('n.scheduled_at IS NOT NULL')
      .andWhere('n.scheduled_at <= :now', { now })
      .andWhere('n.scheduled_at >= :since', { since })
      .andWhere('n.dispatched_at IS NULL')
      // A cancelled scheduled push is never sent.
      .andWhere('n.cancelled_at IS NULL')
      .getMany();

    for (const notification of notifications) {
      const { id, app_id, target_user_ids } = notification;

      // Atomically claim the row so concurrent workers never enqueue twice.
      const claim = await this.notificationRepo
        .createQueryBuilder()
        .update(Notification)
        .set({ dispatched_at: now })
        .where('id = :id AND dispatched_at IS NULL AND cancelled_at IS NULL', { id })
        .execute();
      if (!claim.affected) {
        continue;
      }

      const targetUserIds = parseTargetUserIds(target_user_ids);

      this.logger.log(
        `[Scheduler] Enqueuing scheduled notification ${id} (app=${app_id}) to ${targetUserIds ? targetUserIds.length + ' user(s)' : 'all subscribers'}...`
      );

      await this.pushQueue.add(
        PushJobs.DELIVER,
        {
          notificationId: id,
          appId: app_id,
          targetUserIds,
          fromScheduler: true,
        },
        {
          jobId: `scheduled-push-${id}`,
        }
      );
    }
  }

  private async runDripScheduler(): Promise<void> {
    const campaignsResult = await this.dripCampaignRepo
      .createQueryBuilder('dc')
      .select([
        'dc.id AS campaign_id',
        'dc.app_id AS app_id',
        'ds.id AS step_id',
        'ds.step_number AS step_number',
        'ds.delay_days AS delay_days',
        'ds.scheduled_at_local_time::text AS step_time',
        'ds.notification_payload_json AS notification_payload_json',
      ])
      .innerJoin('drip_steps', 'ds', 'ds.campaign_id = dc.id')
      .where('dc.is_active = true')
      .orderBy('dc.id', 'ASC')
      .addOrderBy('ds.step_number', 'ASC')
      .getRawMany();

    if (campaignsResult.length === 0) {
      return;
    }

    for (const row of campaignsResult) {
      const {
        campaign_id,
        app_id,
        step_id,
        step_number,
        delay_days,
        step_time,
        notification_payload_json,
      } = row;

      if (!step_time) {
        continue;
      }

      const devicesResult = await this.deviceTokenRepo
        .createQueryBuilder('dt')
        .select([
          'dt.id AS device_id',
          'dt.external_user_id AS external_user_id',
          'dt.app_id AS app_id',
        ])
        .where('dt.app_id = :appId', { appId: app_id })
        .andWhere('dt.is_active = true')
        .andWhere(
          `(COALESCE(dt.drip_anchor_date, dt.created_at) + (:delayDays * INTERVAL '1 day')) <= NOW()`,
          { delayDays: delay_days }
        )
        .andWhere(
          `(CURRENT_TIMESTAMP AT TIME ZONE (CASE WHEN dt.timezone = 'Asia/Calcutta' THEN 'Asia/Kolkata' ELSE dt.timezone END))::time >= :stepTime::time
           AND
           (CURRENT_TIMESTAMP AT TIME ZONE (CASE WHEN dt.timezone = 'Asia/Calcutta' THEN 'Asia/Kolkata' ELSE dt.timezone END))::time < (:stepTime::time + INTERVAL '1 minute')`,
          { stepTime: step_time }
        )
        .andWhere((qb) => {
          const subQuery = qb
            .subQuery()
            .select('1')
            .from('drip_sent_logs', 'dsl')
            .where('dsl.drip_step_id = :stepId')
            .andWhere('dsl.device_token_id = dt.id')
            .getQuery();
          return `NOT EXISTS ${subQuery}`;
        })
        .setParameter('stepId', step_id)
        .getRawMany();

      if (devicesResult.length === 0) {
        continue;
      }

      let payload: any;
      try {
        payload =
          typeof notification_payload_json === 'string'
            ? JSON.parse(notification_payload_json)
            : notification_payload_json;
      } catch {
        continue;
      }

      const targetUserIds = devicesResult.map((r: any) => r.external_user_id);
      const deviceIds = devicesResult.map((r: any) => r.device_id);

      this.logger.log(
        `[Drip] Campaign ${campaign_id} / step ${step_number} (id=${step_id}) -> sending to ${targetUserIds.length} device(s)...`
      );

      try {
        // Target the due devices only: another device of the same user may not be due yet.
        await this.pushDispatchService.sendPushNotification(
          app_id,
          payload,
          targetUserIds,
          undefined,
          deviceIds
        );

        if (deviceIds.length > 0) {
          await this.dripSentLogRepo
            .createQueryBuilder()
            .insert()
            .into(DripSentLog)
            .values(
              deviceIds.map((deviceId: number) => ({
                drip_step_id: step_id,
                device_token_id: deviceId,
              }))
            )
            .orIgnore()
            .execute();
        }
      } catch (err) {
        this.logger.error(`[Drip] Failed to send step ${step_id}:`, err);
      }
    }
  }
}

function parseTargetUserIds(targetUserIds: string | null): string[] | undefined {
  if (!targetUserIds) {
    return undefined;
  }
  try {
    const ids = JSON.parse(targetUserIds);
    return Array.isArray(ids) && ids.length > 0 ? ids : undefined;
  } catch {
    return undefined;
  }
}
