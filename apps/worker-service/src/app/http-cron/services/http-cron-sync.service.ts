import { CronJob } from '@vibe-message/database';
import { HttpCronJobs, QueueNames, httpCronSchedulerId } from '@vibe-message/queues';
import type { HttpCronJobPayload } from '@vibe-message/queues';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';

/**
 * On boot, upserts one BullMQ repeatable scheduler per enabled HTTP cron job so the
 * schedule survives Redis flushes. The gateway keeps schedulers in sync on CRUD.
 */
@Injectable()
export class HttpCronSyncService implements OnModuleInit {
  private readonly logger = new Logger(HttpCronSyncService.name);

  constructor(
    @InjectQueue(QueueNames.HTTP_CRON)
    private readonly httpCronQueue: Queue<HttpCronJobPayload>,
    @InjectRepository(CronJob)
    private readonly cronJobRepo: Repository<CronJob>
  ) {}

  async onModuleInit(): Promise<void> {
    await this.syncActiveCronJobs();
  }

  /** Synchronizes all enabled cron jobs from PostgreSQL into BullMQ repeatable schedulers. */
  async syncActiveCronJobs(): Promise<void> {
    try {
      this.logger.log('Syncing enabled HTTP cron jobs to BullMQ schedulers...');
      const activeJobs = await this.cronJobRepo.find({
        where: { is_enabled: true },
      });

      for (const job of activeJobs) {
        await this.registerScheduler(job);
      }

      this.logger.log(
        `Synced ${activeJobs.length} HTTP cron jobs to BullMQ repeatable schedulers.`
      );
    } catch (error: any) {
      this.logger.error(`Failed to sync HTTP cron jobs to BullMQ: ${error.message}`);
    }
  }

  /** Registers or updates the repeatable scheduler of one HTTP cron job. */
  async registerScheduler(cronJob: CronJob): Promise<void> {
    const schedulerId = httpCronSchedulerId(cronJob.id);
    try {
      await this.httpCronQueue.upsertJobScheduler(
        schedulerId,
        { pattern: cronJob.schedule, tz: cronJob.timezone || 'UTC' },
        {
          name: HttpCronJobs.EXECUTE,
          data: {
            cronJobId: cronJob.id,
            isManual: false,
          },
          opts: {
            removeOnComplete: true,
            removeOnFail: false,
          },
        }
      );
      this.logger.log(
        `Registered HTTP cron scheduler "${schedulerId}" (${cronJob.schedule}) for ${cronJob.url}`
      );
    } catch (error: any) {
      this.logger.error(
        `Failed to register HTTP cron scheduler "${schedulerId}": ${error.message}`
      );
    }
  }
}
