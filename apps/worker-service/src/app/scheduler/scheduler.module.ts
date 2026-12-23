import {
  App,
  DeviceToken,
  DripCampaign,
  DripSentLog,
  DripStep,
  Notification,
  SystemSettings,
} from '@vibe-message/database';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { PushModule } from '../push/push.module';
import { SchedulerProcessor } from './processors/scheduler.processor';
import { RepeatableJobsService } from './services/repeatable-jobs.service';
import { SchedulerService } from './services/scheduler.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      App,
      Notification,
      DeviceToken,
      DripCampaign,
      DripStep,
      DripSentLog,
      SystemSettings,
    ]),
    PushModule,
  ],
  providers: [SchedulerService, RepeatableJobsService, SchedulerProcessor],
})
export class SchedulerModule {}
