import { SystemSettings } from '@vibe-message/database';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as ejs from 'ejs';
import * as nodemailer from 'nodemailer';

import { MailerService } from './mailer.service';

jest.mock('nodemailer');
jest.mock('ejs');

describe('MailerService', () => {
  let service: MailerService;

  const smtpConfig = {
    host: 'smtp.env.com',
    port: 587,
    secure: false,
    user: 'sender@test.com',
    pass: 'secret',
    from: 'Vibe <sender@test.com>',
    tlsRejectUnauthorized: true,
  };
  let mailConfig: Record<string, unknown> = smtpConfig;

  const mockConfigService = {
    get: jest.fn((key: string) => (key === 'mail' ? mailConfig : undefined)),
  };

  const mockTransporter = {
    sendMail: jest.fn(),
  };

  const mockSystemSettingsRepo = {
    findOne: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mailConfig = smtpConfig;
    mockTransporter.sendMail.mockResolvedValue({
      messageId: 'msg_123',
      message: JSON.stringify({
        to: [{ address: 'user@test.com' }],
        subject: 'Subject',
        from: [{ address: 'sender@test.com' }],
      }),
    });
    (nodemailer.createTransport as jest.Mock).mockReturnValue(mockTransporter);
    (ejs.renderFile as jest.Mock).mockResolvedValue('<html>Rendered</html>');

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MailerService,
        { provide: getRepositoryToken(SystemSettings), useValue: mockSystemSettingsRepo },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get(MailerService);
  });

  it.each([
    ['account-approved', { name: 'John' }, 'Your Vibe-message Account Has Been Approved!'],
    ['account-banned', { name: 'John' }, 'Your Vibe-message Account Has Been Suspended'],
    [
      'account-warning',
      { name: 'John', warningMessage: 'Warning!' },
      'Account Warning - Vibe-message',
    ],
    [
      'app-limit-updated',
      { name: 'John', oldLimit: 2, newLimit: 5 },
      'Your App Creation Limit Has Been Updated - Vibe-message',
    ],
    [
      'app-shared-access',
      { name: 'John', appName: 'App1', role: 'moderator', ownerName: 'Owner', isUpdate: false },
      'App Access Granted: App1 - Vibe-message',
    ],
    [
      'app-shared-access',
      { name: 'John', appName: 'App1', role: 'viewer', ownerName: 'Owner', isUpdate: true },
      'App Access Updated: App1 - Vibe-message',
    ],
    [
      'reset-password',
      { name: 'John', resetUrl: 'http://reset' },
      'Reset Your Vibe-message Password',
    ],
    [
      'verify-email',
      { name: 'John', verifyUrl: 'http://verify' },
      'Verify Your Vibe-message Email Address',
    ],
  ] as const)('sends %s with the original subject', async (template, data, subject) => {
    await service.sendTemplate('user@test.com', template, { ...data });

    expect(ejs.renderFile).toHaveBeenCalledWith(
      expect.stringMatching(new RegExp(`assets[\\\\/]templates[\\\\/]${template}\\.ejs$`)),
      data
    );
    expect(mockTransporter.sendMail).toHaveBeenCalledWith({
      from: 'Vibe <sender@test.com>',
      to: 'user@test.com',
      subject,
      html: '<html>Rendered</html>',
    });
    expect(nodemailer.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.env.com',
        auth: { user: 'sender@test.com', pass: 'secret' },
      })
    );
  });

  it('uses SMTP_USER as sender when SMTP_FROM does not match it', async () => {
    mailConfig = { ...smtpConfig, from: 'Other <other@test.com>' };
    await service.sendTemplate('user@test.com', 'account-approved', { name: 'John' });
    expect(mockTransporter.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ from: 'Vibe-message <sender@test.com>' })
    );
  });

  it('falls back to system_settings SMTP, then to the jsonTransport preview', async () => {
    mailConfig = { ...smtpConfig, host: '' };

    mockSystemSettingsRepo.findOne.mockResolvedValueOnce({
      id: 1,
      smtp_host: 'smtp.db.com',
      smtp_port: 465,
      smtp_secure: true,
      smtp_user: 'dbuser@test.com',
      smtp_pass: 'dbpass',
      smtp_from: 'dbuser@test.com',
    });

    await service.sendTemplate('user@test.com', 'account-approved', { name: 'DB SMTP' });
    expect(nodemailer.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ host: 'smtp.db.com', port: 465, secure: true })
    );

    mockSystemSettingsRepo.findOne.mockResolvedValueOnce(null);
    mockTransporter.sendMail.mockResolvedValueOnce({
      message: JSON.stringify({ to: [{ address: 'u@test.com' }] }),
    });

    await service.sendTemplate('user@test.com', 'account-approved', { name: 'Dev Mode' });
    expect(nodemailer.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ jsonTransport: true })
    );
    expect(mockTransporter.sendMail).toHaveBeenLastCalledWith(
      expect.objectContaining({ from: 'Vibe Message <dev@example.com>' })
    );
  });

  it('rethrows transport errors so BullMQ retries the job', async () => {
    mockTransporter.sendMail.mockRejectedValueOnce(new Error('SMTP down'));
    await expect(
      service.sendTemplate('user@test.com', 'account-banned', { name: 'John' })
    ).rejects.toThrow('SMTP down');
  });
});
