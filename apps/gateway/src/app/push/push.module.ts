import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeviceToken, DeviceTopic, Notification, NotificationLog } from '@vibe-message/database';

import { InboxService } from './services/inbox.service';
import { NotificationEngagementService } from './services/notification-engagement.service';
import { PushService } from './services/push.service';

@Module({
  imports: [TypeOrmModule.forFeature([Notification, NotificationLog, DeviceToken, DeviceTopic])],
  providers: [PushService, NotificationEngagementService, InboxService],
  exports: [PushService, NotificationEngagementService, InboxService],
})
export class PushModule {}
