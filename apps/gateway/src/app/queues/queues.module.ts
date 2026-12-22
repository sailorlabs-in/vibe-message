import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { queueRegistrations } from '@vibe-message/queues';

/**
 * Registers every BullMQ queue once (with its default job options) and makes
 * the Queue instances injectable everywhere with `@InjectQueue(QueueNames.X)`.
 * The gateway only produces jobs; the worker-service consumes them.
 */
@Global()
@Module({
  imports: [BullModule.registerQueue(...queueRegistrations())],
  exports: [BullModule],
})
export class QueuesModule {}
