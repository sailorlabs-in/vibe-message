import { CronJobs } from '@vibe-message/queues';
import { Test } from '@nestjs/testing';

import { SchedulerService } from '../services/scheduler.service';
import { SchedulerProcessor } from './scheduler.processor';

describe('SchedulerProcessor', () => {
  const mockSchedulerService = {
    handleCleanup: jest.fn().mockResolvedValue(undefined),
    handleTimezoneScheduler: jest.fn().mockResolvedValue(undefined),
  };

  let processor: SchedulerProcessor;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        SchedulerProcessor,
        { provide: SchedulerService, useValue: mockSchedulerService },
      ],
    }).compile();
    processor = module.get(SchedulerProcessor);
  });

  it('routes cleanup and scheduler jobs, ignores unknown job names', async () => {
    await processor.process({ name: CronJobs.CLEANUP, data: {} } as any);
    expect(mockSchedulerService.handleCleanup).toHaveBeenCalled();

    await processor.process({ name: CronJobs.SCHEDULER, data: {} } as any);
    expect(mockSchedulerService.handleTimezoneScheduler).toHaveBeenCalled();

    const ignored = await processor.process({ name: 'unknown-job', data: {} } as any);
    expect(ignored).toEqual({ ignored: true });
  });
});
