import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { MailJobs, QueueNames, type MailJobPayload, type MailTemplate } from '@vibe-message/queues';
import { Queue } from 'bullmq';

import type {
  AccountApprovedData,
  AccountBannedData,
  AccountWarningData,
  AppLimitUpdatedData,
  AppSharedAccessData,
  EmailVerificationData,
  PasswordResetData,
} from '../types/email.types';

/**
 * Queues transactional emails. The worker-service renders the EJS template,
 * picks the subject and sends through SMTP (env or system settings).
 * Each method resolves once the job is queued, not when the mail is sent.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    @InjectQueue(QueueNames.MAIL)
    private readonly mailQueue: Queue<MailJobPayload>
  ) {}

  async sendAccountApprovedEmail(to: string, data: AccountApprovedData): Promise<void> {
    await this.enqueue(to, 'account-approved', { ...data });
  }

  async sendAccountBannedEmail(to: string, data: AccountBannedData): Promise<void> {
    await this.enqueue(to, 'account-banned', { ...data });
  }

  async sendAccountWarningEmail(to: string, data: AccountWarningData): Promise<void> {
    await this.enqueue(to, 'account-warning', { ...data });
  }

  async sendAppLimitUpdatedEmail(to: string, data: AppLimitUpdatedData): Promise<void> {
    await this.enqueue(to, 'app-limit-updated', { ...data });
  }

  async sendAppSharedAccessEmail(to: string, data: AppSharedAccessData): Promise<void> {
    await this.enqueue(to, 'app-shared-access', { ...data });
  }

  async sendPasswordResetEmail(to: string, data: PasswordResetData): Promise<void> {
    await this.enqueue(to, 'reset-password', { ...data });
  }

  async sendEmailVerificationEmail(to: string, data: EmailVerificationData): Promise<void> {
    await this.enqueue(to, 'verify-email', { ...data });
  }

  private async enqueue(
    to: string,
    template: MailTemplate,
    data: Record<string, unknown>
  ): Promise<void> {
    try {
      await this.mailQueue.add(MailJobs.SEND, { to, template, data });
      this.logger.log(`Queued "${template}" email to ${to}`);
    } catch (error) {
      this.logger.error(
        `Failed to queue "${template}" email to ${to}: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
      throw error;
    }
  }
}
