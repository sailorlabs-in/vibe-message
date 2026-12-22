import { DeviceToken, Notification, NotificationLog } from '@vibe-message/database';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { PushProcessor } from './processors/push.processor';
import { PushDeliveryService } from './services/push-delivery.service';
import { PushDispatchService } from './services/push-dispatch.service';

@Module({
  imports: [TypeOrmModule.forFeature([Notification, NotificationLog, DeviceToken])],
  providers: [PushDeliveryService, PushDispatchService, PushProcessor],
  exports: [PushDispatchService],
})
export class PushModule {}
