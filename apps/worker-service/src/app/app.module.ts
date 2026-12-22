import { ConfigModule } from '@vibe-message/config';
import { DatabaseModule } from '@vibe-message/database';
import { LoggerModule } from '@vibe-message/logger';
import { RedisModule } from '@vibe-message/redis';
import { WebPushModule } from '@vibe-message/web-push';
import { Module } from '@nestjs/common';

import { EmailModule } from './email/email.module';
import { HealthModule } from './health/health.module';
import { HttpCronModule } from './http-cron/http-cron.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PushModule } from './push/push.module';
import { WorkerQueuesModule } from './queues/worker-queues.module';
import { SchedulerModule } from './scheduler/scheduler.module';

@Module({
  imports: [
    ConfigModule,
    LoggerModule,
    DatabaseModule,
    RedisModule,
    WebPushModule,
    WorkerQueuesModule,
    PushModule,
    SchedulerModule,
    HttpCronModule,
    EmailModule,
    NotificationsModule,
    HealthModule,
  ],
})
export class AppModule {}
