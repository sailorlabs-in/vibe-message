import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { CronJob } from '@vibe-message/database';
import {
  HttpCronJobs,
  QueueNames,
  httpCronSchedulerId,
  type HttpCronJobPayload,
} from '@vibe-message/queues';
import { Queue } from 'bullmq';

/**
 * Producer side of HTTP cron jobs: keeps the BullMQ job scheduler of each
 * cron job in step with the database and queues "run now" executions.
 * The worker-service executes the requests and re-syncs all schedulers at boot.
 */
@Injectable()
export class HttpCronSchedulerService {
  private readonly logger = new Logger(HttpCronSchedulerService.name);

  constructor(
    @InjectQueue(QueueNames.HTTP_CRON)
    private readonly httpCronQueue: Queue<HttpCronJobPayload>
  ) {}

  /** Registers or updates the repeatable scheduler of a cron job. */
  async registerScheduler(cronJob: CronJob): Promise<void> {
    const schedulerId = httpCronSchedulerId(cronJob.id);
    try {
      await this.httpCronQueue.upsertJobScheduler(
        schedulerId,
        { pattern: cronJob.schedule, tz: cronJob.timezone || 'UTC' },
        {
          name: HttpCronJobs.EXECUTE,
          data: { cronJobId: cronJob.id, isManual: false },
          opts: { removeOnComplete: true, removeOnFail: false },
        }
      );
      this.logger.log(
        `✅ Registered HTTP cron scheduler "${schedulerId}" (${cronJob.schedule}) for ${cronJob.url}`
      );
    } catch (error) {
      this.logger.error(
        `❌ Failed to register HTTP cron scheduler "${schedulerId}": ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }

  /** Removes the scheduler when a cron job is paused or deleted. */
  async removeScheduler(cronJobId: number): Promise<void> {
    const schedulerId = httpCronSchedulerId(cronJobId);
    try {
      await this.httpCronQueue.removeJobScheduler(schedulerId);
      this.logger.log(`🗑️ Removed HTTP cron scheduler "${schedulerId}" from BullMQ.`);
    } catch (error) {
      this.logger.warn(
        `⚠️ Failed to remove HTTP cron scheduler "${schedulerId}": ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }

  /** Queues an immediate one-off execution ("Run Now"). */
  async triggerNow(cronJobId: number) {
    return this.httpCronQueue.add(
      HttpCronJobs.EXECUTE,
      { cronJobId, isManual: true },
      { removeOnComplete: true }
    );
  }
}
