import { SystemSettings } from '@vibe-message/database';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { EmailProcessor } from './processors/email.processor';
import { MailerService } from './services/mailer.service';

@Module({
  imports: [TypeOrmModule.forFeature([SystemSettings])],
  providers: [MailerService, EmailProcessor],
})
export class EmailModule {}
