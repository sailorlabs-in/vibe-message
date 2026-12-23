import { Module } from '@nestjs/common';

import { EmailService } from './services/email.service';

/** Producer side of the mail queue (the queue itself is registered by QueuesModule). */
@Module({
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule {}
