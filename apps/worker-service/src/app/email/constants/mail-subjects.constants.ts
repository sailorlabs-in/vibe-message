import type { MailTemplate } from '@vibe-message/queues';

/** Subject line per template, identical to the old server's MailService methods. */
export const MAIL_SUBJECTS: Record<MailTemplate, (data: Record<string, unknown>) => string> = {
  'account-approved': () => 'Your Vibe-message Account Has Been Approved!',
  'account-banned': () => 'Your Vibe-message Account Has Been Suspended',
  'account-warning': () => 'Account Warning - Vibe-message',
  'app-limit-updated': () => 'Your App Creation Limit Has Been Updated - Vibe-message',
  'app-shared-access': (data) =>
    `App Access ${data['isUpdate'] ? 'Updated' : 'Granted'}: ${data['appName']} - Vibe-message`,
  'reset-password': () => 'Reset Your Vibe-message Password',
  'verify-email': () => 'Verify Your Vibe-message Email Address',
};

export const DEV_MAIL_FROM = 'Vibe Message <dev@example.com>';
export const DEFAULT_SMTP_PORT = 587;
