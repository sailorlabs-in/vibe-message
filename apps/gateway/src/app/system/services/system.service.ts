import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { encryptPayload } from '@vibe-message/common';
import { SystemSettings } from '@vibe-message/database';
import { ErrorCodes } from '@vibe-message/shared-constants';
import { Repository } from 'typeorm';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import { MASKED_SECRET } from '../constants/system.constants';

interface MailSettings {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

/** Body accepted by PUT /system/settings (every field optional). */
export interface UpdateSystemSettingsInput {
  default_retention_days?: number | string;
  smtp_host?: string;
  smtp_port?: number | string;
  smtp_secure?: boolean | string;
  smtp_user?: string;
  smtp_pass?: string;
  smtp_from?: string;
  hide_forgot_password?: boolean;
  hide_email_verification?: boolean;
}

/**
 * Global system settings (row id 1 of `system_settings`). SMTP values set in
 * the environment win over the stored ones and cannot be changed from the UI.
 */
@Injectable()
export class SystemService {
  constructor(
    @InjectRepository(SystemSettings)
    private readonly systemSettingsRepository: Repository<SystemSettings>,
    private readonly configService: ConfigService
  ) {}

  private get mail(): MailSettings {
    return this.configService.getOrThrow<MailSettings>('mail');
  }

  private get smtpEnvConfigured(): boolean {
    return !!this.mail.host;
  }

  private findSettings(): Promise<SystemSettings | null> {
    return this.systemSettingsRepository.findOne({ where: { id: 1 } });
  }

  /** Login/signup page flags, AES-encrypted with the system key. */
  async getPublicSettings(): Promise<string> {
    const isSelfHosted = this.configService.get<boolean>('app.isSelfHosted') ?? false;
    const settings = await this.findSettings();

    const smtpConfigured = this.smtpEnvConfigured || !!(settings && settings.smtp_host);

    const rawData = !smtpConfigured
      ? {
          is_self_hosted: isSelfHosted,
          hide_forgot_password: true,
          hide_email_verification: true,
        }
      : {
          is_self_hosted: isSelfHosted,
          hide_forgot_password: settings ? settings.hide_forgot_password : false,
          hide_email_verification: settings ? settings.hide_email_verification : false,
        };

    return encryptPayload(rawData, this.configService.get<string>('crypto.systemKey'));
  }

  async getSettings() {
    const settings = await this.findSettings();
    const mail = this.mail;
    const smtpEnvConfigured = this.smtpEnvConfigured;

    return {
      default_retention_days: settings ? settings.default_retention_days : 14,
      smtp_host: smtpEnvConfigured ? mail.host : settings?.smtp_host || '',
      smtp_port: smtpEnvConfigured ? mail.port : settings?.smtp_port || 587,
      smtp_secure: smtpEnvConfigured ? mail.secure : settings?.smtp_secure || false,
      smtp_user: smtpEnvConfigured ? mail.user : settings?.smtp_user || '',
      smtp_pass: smtpEnvConfigured
        ? mail.pass
          ? MASKED_SECRET
          : ''
        : settings?.smtp_pass
          ? MASKED_SECRET
          : '',
      smtp_from: smtpEnvConfigured ? mail.from : settings?.smtp_from || '',
      smtp_env_configured: smtpEnvConfigured,
      hide_forgot_password: settings ? settings.hide_forgot_password : false,
      hide_email_verification: settings ? settings.hide_email_verification : false,
    };
  }

  async updateSettings(input: UpdateSystemSettingsInput) {
    const {
      default_retention_days,
      smtp_host,
      smtp_port,
      smtp_secure,
      smtp_user,
      smtp_pass,
      smtp_from,
      hide_forgot_password,
      hide_email_verification,
    } = input;

    if (default_retention_days !== undefined) {
      const parsedDays = Number(default_retention_days);
      if (isNaN(parsedDays) || parsedDays < 1) {
        throw CustomExceptionFactory.create(ErrorCodes.SYSTEM_INVALID_RETENTION_DAYS);
      }
    }

    let settings = await this.findSettings();
    if (!settings) {
      settings = this.systemSettingsRepository.create({ id: 1 });
    }

    if (default_retention_days !== undefined) {
      settings.default_retention_days = Math.floor(Number(default_retention_days));
    }

    // SMTP settings are editable only when they are not configured via env
    if (!this.smtpEnvConfigured) {
      if (smtp_host !== undefined) {
        settings.smtp_host = smtp_host;
      }
      if (smtp_port !== undefined) {
        const parsedPort = Number(smtp_port);
        settings.smtp_port = !isNaN(parsedPort) ? Math.floor(parsedPort) : 587;
      }
      if (smtp_secure !== undefined) {
        settings.smtp_secure = smtp_secure === true || smtp_secure === 'true';
      }
      if (smtp_user !== undefined) {
        settings.smtp_user = smtp_user;
      }
      if (smtp_from !== undefined) {
        settings.smtp_from = smtp_from;
      }
      // Keep the stored password when the masked placeholder comes back
      if (smtp_pass !== undefined && smtp_pass !== MASKED_SECRET) {
        settings.smtp_pass = smtp_pass;
      }
    }

    if (hide_forgot_password !== undefined) {
      settings.hide_forgot_password = !!hide_forgot_password;
    }
    if (hide_email_verification !== undefined) {
      settings.hide_email_verification = !!hide_email_verification;
    }

    await this.systemSettingsRepository.save(settings);

    return {
      default_retention_days: settings.default_retention_days,
      smtp_host: settings.smtp_host,
      smtp_port: settings.smtp_port,
      smtp_secure: settings.smtp_secure,
      smtp_user: settings.smtp_user,
      smtp_from: settings.smtp_from,
      hide_forgot_password: settings.hide_forgot_password,
      hide_email_verification: settings.hide_email_verification,
    };
  }
}
