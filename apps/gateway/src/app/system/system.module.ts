import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { App, Notification, SystemSettings, User } from '@vibe-message/database';

import { InternalNotificationService } from './services/internal-notification.service';
import { SystemService } from './services/system.service';

@Module({
  imports: [TypeOrmModule.forFeature([SystemSettings, App, User, Notification])],
  providers: [SystemService, InternalNotificationService],
  exports: [SystemService, InternalNotificationService],
})
export class SystemModule {}
