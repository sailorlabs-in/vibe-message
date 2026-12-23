import { CronJobs, QueueNames } from '@vibe-message/queues';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';

import { SchedulerService } from '../services/scheduler.service';

@Processor(QueueNames.SCHEDULER_CRON, { concurrency: 1 })
export class SchedulerProcessor extends WorkerHost {
  private readonly logger = new Logger(SchedulerProcessor.name);

  constructor(private readonly schedulerService: SchedulerService) {
    super();
  }

  async process(job: Job): Promise<any> {
    const isManual = job.data?.manual === true;
    this.logger.debug(
      `[BullMQ Cron Worker] Executing cron job '${job.name}' (id=${job.id}, manual=${isManual})`
    );

    switch (job.name) {
      case CronJobs.CLEANUP:
        return await this.schedulerService.handleCleanup();

      case CronJobs.SCHEDULER:
        return await this.schedulerService.handleTimezoneScheduler();

      default:
        this.logger.warn(`[BullMQ Cron Worker] Unknown job name received: ${job.name}`);
        return { ignored: true };
    }
  }
}
