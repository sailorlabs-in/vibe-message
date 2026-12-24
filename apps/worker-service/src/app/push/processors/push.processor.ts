import { PushJobs, QueueNames } from '@vibe-message/queues';
import type { PushJobPayload } from '@vibe-message/queues';
import { RedisService } from '@vibe-message/redis';
import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { OnApplicationBootstrap, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job, Queue } from 'bullmq';

import { PushDeliveryService } from '../services/push-delivery.service';
import type { PushDeliveryResult } from '../services/push-delivery.service';

const DEFAULT_PUSH_CONCURRENCY = 5;

@Processor(QueueNames.PUSH, {
  concurrency: parseInt(process.env.PUSH_WORKER_CONCURRENCY || `${DEFAULT_PUSH_CONCURRENCY}`, 10),
})
export class PushProcessor extends WorkerHost implements OnModuleInit, OnApplicationBootstrap {
  private readonly logger = new Logger(PushProcessor.name);

  constructor(
    private readonly pushDeliveryService: PushDeliveryService,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
    @InjectQueue(QueueNames.PUSH) private readonly pushQueue: Queue<PushJobPayload>
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    this.logger.log('PushProcessor (BullMQ) worker initialized');
    await this.drainLegacyQueue();
  }

  /** Applies `push.workerConcurrency` from the validated config once the worker exists. */
  onApplicationBootstrap(): void {
    const concurrency = this.configService.get<number>('push.workerConcurrency');
    if (concurrency && concurrency > 0) {
      try {
        this.worker.concurrency = concurrency;
      } catch {
        // worker not created (e.g. in unit tests) - decorator default stays in place
      }
    }
  }

  /**
   * Gracefully drain any pending jobs from the legacy Redis list (vibe:push_queue)
   * into BullMQ so no notifications are lost during upgrades.
   */
  private async drainLegacyQueue(): Promise<void> {
    try {
      const length = await this.redisService.getLegacyQueueLength();
      if (length > 0) {
        this.logger.log(
          `Migrating ${length} pending legacy job(s) from vibe:push_queue to BullMQ...`
        );
        let count = 0;
        while (true) {
          const item = await this.redisService.popLegacyQueueItem();
          if (!item) {
            break;
          }
          try {
            const parsed = JSON.parse(item);
            await this.pushQueue.add(PushJobs.DELIVER, {
              notificationId: parsed.notificationId,
              appId: parsed.appId,
              targetUserIds: parsed.targetUserIds,
            });
            count++;
          } catch (e: any) {
            this.logger.error(`Failed to parse and migrate legacy queue item: ${e.message}`);
          }
        }
        this.logger.log(`Successfully migrated ${count} legacy job(s) into BullMQ.`);
      }
    } catch (err: any) {
      this.logger.warn(`Could not inspect or drain legacy queue: ${err.message}`);
    }
  }

  async process(job: Job<PushJobPayload>): Promise<PushDeliveryResult> {
    const { notificationId, appId, targetUserIds, fromScheduler, targetDeviceIds, deferred } =
      job.data;
    this.logger.log(
      `[BullMQ Push Worker] Processing job ${job.id} for notification ${notificationId} (app=${appId}, attempt=${job.attemptsMade + 1})`
    );

    await job.updateProgress(10);

    const result = await this.pushDeliveryService.executePushDelivery(
      notificationId,
      appId,
      targetUserIds,
      fromScheduler,
      targetDeviceIds,
      deferred
    );

    await job.updateProgress(100);

    this.logger.log(
      `[BullMQ Push Worker] Job ${job.id} finished. Delivered: ${result.sent}, Failed: ${result.failed}`
    );

    return result;
  }
}
