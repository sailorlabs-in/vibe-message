import { CronJobs, QueueNames, SchedulerIds } from '@vibe-message/queues';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';

import {
  CLEANUP_CRON_PATTERN,
  TIMEZONE_SCHEDULER_CRON_PATTERN,
} from '../constants/scheduler.constants';

@Injectable()
export class RepeatableJobsService implements OnModuleInit {
  private readonly logger = new Logger(RepeatableJobsService.name);

  constructor(
    @InjectQueue(QueueNames.SCHEDULER_CRON)
    private readonly cronQueue: Queue
  ) {}

  async onModuleInit(): Promise<void> {
    await this.registerRepeatableJobs();
  }

  /**
   * Registers BullMQ repeatable jobs for all system crons.
   * BullMQ ensures exactly one worker across the entire cluster executes each scheduled tick.
   */
  async registerRepeatableJobs(): Promise<void> {
    this.logger.log('Initializing BullMQ repeatable cron jobs...');

    try {
      // 1. Daily midnight cleanup job (00:00 every day)
      await this.cronQueue.upsertJobScheduler(
        SchedulerIds.MIDNIGHT_CLEANUP,
        { pattern: CLEANUP_CRON_PATTERN },
        {
          name: CronJobs.CLEANUP,
          data: {},
          opts: {
            removeOnComplete: true,
            removeOnFail: false,
          },
        }
      );
      this.logger.log(
        `Registered BullMQ repeatable job: ${CronJobs.CLEANUP} (${CLEANUP_CRON_PATTERN})`
      );

      // 2. Timezone-aware push and drip campaign scheduler (every minute)
      await this.cronQueue.upsertJobScheduler(
        SchedulerIds.TIMEZONE_SCHEDULER,
        { pattern: TIMEZONE_SCHEDULER_CRON_PATTERN },
        {
          name: CronJobs.SCHEDULER,
          data: {},
          opts: {
            removeOnComplete: true,
            removeOnFail: false,
          },
        }
      );
      this.logger.log(
        `Registered BullMQ repeatable job: ${CronJobs.SCHEDULER} (${TIMEZONE_SCHEDULER_CRON_PATTERN})`
      );
    } catch (err: any) {
      this.logger.error(`Failed to register BullMQ repeatable cron jobs: ${err.message}`);
    }
  }
}
