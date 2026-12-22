import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CronJob, CronJobLog, User } from '@vibe-message/database';

import { HttpCronSchedulerService } from './services/http-cron-scheduler.service';
import { HttpCronService } from './services/http-cron.service';

@Module({
  imports: [TypeOrmModule.forFeature([CronJob, CronJobLog, User])],
  providers: [HttpCronService, HttpCronSchedulerService],
  exports: [HttpCronService, HttpCronSchedulerService],
})
export class HttpCronModule {}
