import { SystemSettings } from '@vibe-message/database';
import type { MailTemplate } from '@vibe-message/queues';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as ejs from 'ejs';
import * as nodemailer from 'nodemailer';
import * as path from 'path';
import { Repository } from 'typeorm';

import {
  DEFAULT_SMTP_PORT,
  DEV_MAIL_FROM,
  MAIL_SUBJECTS,
} from '../constants/mail-subjects.constants';

interface MailConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  tlsRejectUnauthorized: boolean;
}

interface ResolvedTransport {
  transporter: nodemailer.Transporter;
  from: string;
  isDevMode: boolean;
}

/**
 * Renders an EJS template and sends it. Transport resolution (same order as the old
 * server's MailService): SMTP_* env (`mail` config) -> system_settings row id 1 ->
 * nodemailer jsonTransport preview that only logs.
 */
@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);

  constructor(
    @InjectRepository(SystemSettings)
    private readonly systemSettingsRepository: Repository<SystemSettings>,
    private readonly configService: ConfigService
  ) {}

  async sendTemplate(
    to: string,
    template: MailTemplate,
    data: Record<string, unknown>
  ): Promise<void> {
    const subjectBuilder = MAIL_SUBJECTS[template];
    if (!subjectBuilder) {
      throw new Error(`Unknown mail template: ${template}`);
    }
    const html = await this.renderTemplate(template, data);
    await this.sendMail({ to, subject: subjectBuilder(data), html });
  }

  private getMailConfig(): MailConfig {
    const mail = this.configService.get<Partial<MailConfig>>('mail') ?? {};
    return {
      host: mail.host ?? '',
      port: mail.port ?? DEFAULT_SMTP_PORT,
      secure: mail.secure ?? false,
      user: mail.user ?? '',
      pass: mail.pass ?? '',
      from: mail.from ?? '',
      tlsRejectUnauthorized: mail.tlsRejectUnauthorized ?? true,
    };
  }

  private async getTransporterAndSender(): Promise<ResolvedTransport> {
    const mail = this.getMailConfig();

    if (mail.host) {
      const { host, port, secure, user, pass, from } = mail;
      const resolvedFrom = this.resolveFromAddress(from, user);
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: user || pass ? { user, pass } : undefined,
        tls: {
          rejectUnauthorized: mail.tlsRejectUnauthorized,
        },
      });
      return { transporter, from: resolvedFrom, isDevMode: false };
    }

    try {
      const settings = await this.systemSettingsRepository.findOne({ where: { id: 1 } });
      if (settings && settings.smtp_host) {
        const host = settings.smtp_host;
        const port = settings.smtp_port || DEFAULT_SMTP_PORT;
        const secure = !!settings.smtp_secure;
        const user = settings.smtp_user || '';
        const pass = settings.smtp_pass || '';
        const from = this.resolveFromAddress(settings.smtp_from || `Vibe Message <${user}>`, user);

        const transporter = nodemailer.createTransport({
          host,
          port,
          secure,
          auth: user || pass ? { user, pass } : undefined,
          tls: {
            rejectUnauthorized: mail.tlsRejectUnauthorized,
          },
        });
        return { transporter, from, isDevMode: false };
      }
    } catch (err) {
      this.logger.error('Error fetching system settings for SMTP:', err);
    }

    const transporter = nodemailer.createTransport({
      jsonTransport: true,
    } as any);
    return { transporter, from: DEV_MAIL_FROM, isDevMode: true };
  }

  private resolveFromAddress(configuredFrom: string, smtpUser: string): string {
    if (!smtpUser) {
      return configuredFrom;
    }

    const configuredAddress = this.extractEmailAddress(configuredFrom);
    if (configuredAddress.toLowerCase() === smtpUser.toLowerCase()) {
      return configuredFrom;
    }

    this.logger.warn(
      `SMTP_FROM (${configuredAddress}) does not match SMTP_USER (${smtpUser}). ` +
        'Using SMTP_USER as sender to avoid provider relay rejection.'
    );
    return `Vibe-message <${smtpUser}>`;
  }

  private extractEmailAddress(value: string): string {
    const bracketMatch = value.match(/<([^>]+)>/);
    return (bracketMatch?.[1] ?? value).trim();
  }

  /** Templates ship next to the webpack bundle in `dist/assets/templates`. */
  private async renderTemplate(
    templateName: string,
    data: Record<string, unknown>
  ): Promise<string> {
    const templatePath = path.join(__dirname, 'assets', 'templates', `${templateName}.ejs`);
    return ejs.renderFile(templatePath, data);
  }

  private async sendMail(options: { to: string; subject: string; html: string }): Promise<void> {
    try {
      const { transporter, from, isDevMode } = await this.getTransporterAndSender();
      const mailOptions = {
        from,
        to: options.to,
        subject: options.subject,
        html: options.html,
      };

      const info = await transporter.sendMail(mailOptions);

      if (isDevMode) {
        const parsed = JSON.parse((info as any).message);
        this.logger.log(
          `\nMAIL PREVIEW - not actually sent\n` +
            `   To      : ${parsed.to?.[0]?.address ?? options.to}\n` +
            `   Subject : ${parsed.subject}\n` +
            `   From    : ${parsed.from?.[0]?.address ?? from}\n`
        );
      } else {
        this.logger.log(`Email sent to ${options.to} - messageId: ${info.messageId}`);
      }
    } catch (error) {
      this.logger.error(`Failed to send email to ${options.to}:`, error);
      throw error;
    }
  }
}
