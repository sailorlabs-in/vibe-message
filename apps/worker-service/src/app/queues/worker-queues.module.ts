import { queueRegistrations } from '@vibe-message/queues';
import { RedisService } from '@vibe-message/redis';
import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';

/**
 * Root BullMQ connection plus every queue the worker touches, registered once with
 * the shared default job options and exported globally so feature modules can
 * `@InjectQueue(QueueNames.X)` without registering the queue again.
 */
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [RedisService],
      useFactory: (redisService: RedisService) => ({
        connection: redisService.getBullMqConnectionOptions(),
      }),
    }),
    BullModule.registerQueue(...queueRegistrations()),
  ],
  exports: [BullModule],
})
export class WorkerQueuesModule {}
