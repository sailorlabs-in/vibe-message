/**
 * Stand-in for `nodemailer` (mapped in jest.e2e.config.js): records every
 * message instead of talking SMTP. `jsonTransport: true` transports answer
 * like the real one (a JSON `message`), because the mailer logs a preview
 * from it.
 */
export interface SentMail {
  from: string;
  to: string;
  subject: string;
  html: string;
  /** Options of the transport that sent it. */
  transport: Record<string, unknown>;
}

export const mailMock = {
  /** Options passed to every nodemailer.createTransport call. */
  transports: [] as Array<Record<string, unknown>>,
  sent: [] as SentMail[],
  /** Makes the next sendMail call reject. */
  failNext: false,
  reset(): void {
    this.transports.length = 0;
    this.sent.length = 0;
    this.failNext = false;
  },
};

export type Transporter = ReturnType<typeof createTransport>;

export function createTransport(options: Record<string, unknown> = {}) {
  mailMock.transports.push(options);
  return {
    options,
    async sendMail(mail: Omit<SentMail, 'transport'>) {
      if (mailMock.failNext) {
        mailMock.failNext = false;
        throw new Error('SMTP unavailable (e2e stub)');
      }
      mailMock.sent.push({ ...mail, transport: options });
      const messageId = `<e2e-${mailMock.sent.length}@vibe-message.test>`;
      if (options.jsonTransport) {
        return {
          messageId,
          message: JSON.stringify({
            from: [{ address: mail.from }],
            to: [{ address: mail.to }],
            subject: mail.subject,
            html: mail.html,
          }),
        };
      }
      return { messageId, accepted: [mail.to], rejected: [] };
    },
    async verify() {
      return true;
    },
    close(): void {
      /* nothing to release */
    },
  };
}

export async function createTestAccount() {
  return {
    user: 'e2e@ethereal.test',
    pass: 'e2e',
    smtp: { host: 'smtp.e2e.invalid', port: 587, secure: false },
  };
}

export function getTestMessageUrl(): false {
  return false;
}

export default { createTransport, createTestAccount, getTestMessageUrl };
