import { MailJobs } from '@vibe-message/queues';
import { Test } from '@nestjs/testing';

import { MailerService } from '../services/mailer.service';
import { EmailProcessor } from './email.processor';

describe('EmailProcessor', () => {
  const mockMailerService = { sendTemplate: jest.fn().mockResolvedValue(undefined) };
  let processor: EmailProcessor;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [EmailProcessor, { provide: MailerService, useValue: mockMailerService }],
    }).compile();
    processor = module.get(EmailProcessor);
  });

  it('sends the templated mail for send-mail jobs', async () => {
    const res = await processor.process({
      id: '1',
      name: MailJobs.SEND,
      data: { to: 'a@b.com', template: 'verify-email', data: { name: 'A', verifyUrl: 'x' } },
    } as any);
    expect(mockMailerService.sendTemplate).toHaveBeenCalledWith('a@b.com', 'verify-email', {
      name: 'A',
      verifyUrl: 'x',
    });
    expect(res).toEqual({ success: true });
  });

  it('ignores unknown job names', async () => {
    const res = await processor.process({ id: '2', name: 'other', data: {} } as any);
    expect(mockMailerService.sendTemplate).not.toHaveBeenCalled();
    expect(res).toEqual({ success: false, reason: 'unknown job name' });
  });
});
