import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Notification, NotificationLog } from '@vibe-message/database';

import { PushService } from './services/push.service';

@Module({
  imports: [TypeOrmModule.forFeature([Notification, NotificationLog])],
  providers: [PushService],
  exports: [PushService],
})
export class PushModule {}
