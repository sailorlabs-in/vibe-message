import { Module } from '@nestjs/common';
import { DatabaseModule } from '@vibe-message/database';

import { HealthController } from './health.controller';

/** RedisService and the queues come from global modules. */
@Module({
  imports: [DatabaseModule],
  controllers: [HealthController],
})
export class HealthModule {}
