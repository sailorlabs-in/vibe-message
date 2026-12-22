import { CronJob, CronJobLog } from '@vibe-message/database';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { NotificationsModule } from '../notifications/notifications.module';
import { HttpCronProcessor } from './processors/http-cron.processor';
import { HttpCronSyncService } from './services/http-cron-sync.service';

@Module({
  imports: [TypeOrmModule.forFeature([CronJob, CronJobLog]), NotificationsModule],
  providers: [HttpCronProcessor, HttpCronSyncService],
})
export class HttpCronModule {}
