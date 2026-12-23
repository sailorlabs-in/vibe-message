import { CronJob } from '@vibe-message/database';
import { HttpCronJobs, QueueNames } from '@vibe-message/queues';
import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { HttpCronSyncService } from './http-cron-sync.service';

describe('HttpCronSyncService', () => {
  let service: HttpCronSyncService;

  const mockQueue = {
    upsertJobScheduler: jest.fn().mockResolvedValue(undefined),
  };

  const mockCronJobRepo = {
    find: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HttpCronSyncService,
        { provide: getQueueToken(QueueNames.HTTP_CRON), useValue: mockQueue },
        { provide: getRepositoryToken(CronJob), useValue: mockCronJobRepo },
      ],
    }).compile();

    service = module.get(HttpCronSyncService);
  });

  it('syncs enabled cron jobs to repeatable schedulers on init', async () => {
    mockCronJobRepo.find.mockResolvedValueOnce([
      { id: 1, schedule: '* * * * *', url: 'https://test.com', is_enabled: true },
    ]);

    await service.onModuleInit();
    expect(mockCronJobRepo.find).toHaveBeenCalledWith({ where: { is_enabled: true } });
    expect(mockQueue.upsertJobScheduler).toHaveBeenCalledWith(
      'http-cron-1',
      { pattern: '* * * * *', tz: 'UTC' },
      {
        name: HttpCronJobs.EXECUTE,
        data: { cronJobId: 1, isManual: false },
        opts: { removeOnComplete: true, removeOnFail: false },
      }
    );
  });

  it('handles a sync error gracefully', async () => {
    mockCronJobRepo.find.mockRejectedValueOnce(new Error('DB unreachable'));
    await expect(service.syncActiveCronJobs()).resolves.toBeUndefined();
  });

  it('handles a scheduler registration error gracefully', async () => {
    mockQueue.upsertJobScheduler.mockRejectedValueOnce(new Error('BullMQ failure'));
    await expect(
      service.registerScheduler({ id: 3, schedule: '0 * * * *', url: 'https://test.com' } as any)
    ).resolves.toBeUndefined();
  });
});
