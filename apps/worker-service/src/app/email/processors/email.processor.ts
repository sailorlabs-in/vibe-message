import { MailJobs, QueueNames } from '@vibe-message/queues';
import type { MailJobPayload } from '@vibe-message/queues';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';

import { MailerService } from '../services/mailer.service';

@Processor(QueueNames.MAIL)
export class EmailProcessor extends WorkerHost {
  private readonly logger = new Logger(EmailProcessor.name);

  constructor(private readonly mailerService: MailerService) {
    super();
  }

  async process(job: Job<MailJobPayload>): Promise<{ success: boolean; reason?: string }> {
    switch (job.name) {
      case MailJobs.SEND: {
        const { to, template, data } = job.data;
        this.logger.log(`Processing mail job ${job.id} (template=${template})`);
        await this.mailerService.sendTemplate(to, template, data ?? {});
        return { success: true };
      }
      default:
        this.logger.warn(`Unknown job name "${job.name}" in queue ${QueueNames.MAIL}`);
        return { success: false, reason: 'unknown job name' };
    }
  }
}
