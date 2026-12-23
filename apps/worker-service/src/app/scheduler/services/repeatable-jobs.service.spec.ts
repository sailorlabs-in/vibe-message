import { CronJobs, QueueNames } from '@vibe-message/queues';
import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';

import { RepeatableJobsService } from './repeatable-jobs.service';

describe('RepeatableJobsService', () => {
  const mockCronQueue = {
    upsertJobScheduler: jest.fn().mockResolvedValue(undefined),
  };

  let service: RepeatableJobsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        RepeatableJobsService,
        { provide: getQueueToken(QueueNames.SCHEDULER_CRON), useValue: mockCronQueue },
      ],
    }).compile();
    service = module.get(RepeatableJobsService);
  });

  it('registers the midnight cleanup and per-minute scheduler on init', async () => {
    await service.onModuleInit();
    expect(mockCronQueue.upsertJobScheduler).toHaveBeenCalledTimes(2);
    expect(mockCronQueue.upsertJobScheduler).toHaveBeenCalledWith(
      'system-midnight-cleanup',
      { pattern: '0 0 * * *' },
      expect.objectContaining({ name: CronJobs.CLEANUP })
    );
    expect(mockCronQueue.upsertJobScheduler).toHaveBeenCalledWith(
      'system-timezone-scheduler',
      { pattern: '* * * * *' },
      expect.objectContaining({ name: CronJobs.SCHEDULER })
    );
  });

  it('swallows registration errors', async () => {
    mockCronQueue.upsertJobScheduler.mockRejectedValueOnce(new Error('BullMQ failure'));
    await expect(service.registerRepeatableJobs()).resolves.toBeUndefined();
  });
});
