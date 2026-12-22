import { MailJobs } from '@vibe-message/queues';

import {
  createWorkerApp,
  mailMock,
  QueueNames,
  templateMock,
  type WorkerApp,
} from '../utils/worker-app';

describe('Email processor (e2e)', () => {
  let w: WorkerApp;

  beforeAll(async () => {
    w = await createWorkerApp();
  });

  afterAll(async () => {
    await w.close();
  });

  beforeEach(() => {
    mailMock.reset();
    templateMock.requested.length = 0;
  });

  it('renders the template and sends it through the SMTP transport from SMTP_*', async () => {
    const outcome = await w.run(QueueNames.MAIL, MailJobs.SEND, {
      to: 'reset-me@example.com',
      template: 'reset-password',
      data: { name: 'Reset Me', resetUrl: 'http://localhost:3001/reset-password?token=e2e-token' },
    });

    expect(outcome).toMatchObject({ state: 'completed', result: { success: true } });
    expect(templateMock.requested).toEqual([
      expect.stringMatching(/assets[\\/]templates[\\/]reset-password\.ejs$/),
    ]);
    expect(mailMock.sent).toHaveLength(1);
    const mail = mailMock.sent[0];
    expect(mail).toMatchObject({
      to: 'reset-me@example.com',
      subject: 'Reset Your Vibe-message Password',
    });
    expect(mail.from).toContain(process.env.SMTP_USER as string);
    expect(mail.html).toContain('Reset Me');
    expect(mail.html).toContain('http://localhost:3001/reset-password?token=e2e-token');
    expect(mail.transport).toMatchObject({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT),
      secure: false,
    });
  });

  it('fails the job when SMTP rejects the message', async () => {
    mailMock.failNext = true;

    const outcome = await w.run(
      QueueNames.MAIL,
      MailJobs.SEND,
      {
        to: 'smtp-down@example.com',
        template: 'verify-email',
        data: { name: 'Down', verifyUrl: 'x' },
      },
      { attempts: 1 }
    );

    expect(outcome).toMatchObject({ state: 'failed', failedReason: 'SMTP unavailable (e2e stub)' });
    expect(mailMock.sent).toHaveLength(0);
  });
});
