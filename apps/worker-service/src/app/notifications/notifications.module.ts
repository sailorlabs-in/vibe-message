import { App, User } from '@vibe-message/database';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { InternalNotificationService } from './services/internal-notification.service';

@Module({
  imports: [TypeOrmModule.forFeature([App, User])],
  providers: [InternalNotificationService],
  exports: [InternalNotificationService],
})
export class NotificationsModule {}
