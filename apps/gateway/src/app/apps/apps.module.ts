import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { App, AppMember, User } from '@vibe-message/database';

import { EmailModule } from '../email/email.module';

import { AppsService } from './services/apps.service';

@Module({
  imports: [TypeOrmModule.forFeature([App, User, AppMember]), EmailModule],
  providers: [AppsService],
  exports: [AppsService],
})
export class AppsModule {}
