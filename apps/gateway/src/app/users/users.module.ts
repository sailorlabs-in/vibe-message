import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { App, User, Warning } from '@vibe-message/database';

import { EmailModule } from '../email/email.module';
import { SystemModule } from '../system/system.module';

import { UsersService } from './services/users.service';

@Module({
  imports: [TypeOrmModule.forFeature([User, Warning, App]), SystemModule, EmailModule],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
