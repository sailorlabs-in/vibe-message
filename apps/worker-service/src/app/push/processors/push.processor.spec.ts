import { QueueNames } from '@vibe-message/queues';
import { RedisService } from '@vibe-message/redis';
import { getQueueToken } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';

import { PushDeliveryService } from '../services/push-delivery.service';
import { PushProcessor } from './push.processor';

describe('PushProcessor', () => {
  let processor: PushProcessor;

  const mockPushDeliveryService = {
    executePushDelivery: jest.fn().mockResolvedValue({ sent: 5, failed: 0 }),
  };

  const mockRedisService = {
    getLegacyQueueLength: jest.fn(),
    popLegacyQueueItem: jest.fn(),
  };

  const mockPushQueue = {
    add: jest.fn().mockResolvedValue({ id: 'job_1' }),
  };

  const mockConfigService = { get: jest.fn().mockReturnValue(5) };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockRedisService.getLegacyQueueLength.mockResolvedValue(1);
    mockRedisService.popLegacyQueueItem
      .mockResolvedValueOnce(
        JSON.stringify({ notificationId: 1, appId: 10, targetUserIds: ['u1'] })
      )
      .mockResolvedValueOnce(null);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PushProcessor,
        { provide: PushDeliveryService, useValue: mockPushDeliveryService },
        { provide: RedisService, useValue: mockRedisService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: getQueueToken(QueueNames.PUSH), useValue: mockPushQueue },
      ],
    }).compile();

    processor = module.get(PushProcessor);
  });

  it('drains the legacy vibe:push_queue list into BullMQ on init', async () => {
    await processor.onModuleInit();
    expect(mockRedisService.getLegacyQueueLength).toHaveBeenCalled();
    expect(mockPushQueue.add).toHaveBeenCalledWith('deliver-push', {
      notificationId: 1,
      appId: 10,
      targetUserIds: ['u1'],
    });
  });

  it('skips draining when the legacy list is empty', async () => {
    mockRedisService.getLegacyQueueLength.mockResolvedValueOnce(0);
    await processor.onModuleInit();
    expect(mockRedisService.popLegacyQueueItem).not.toHaveBeenCalled();
    expect(mockPushQueue.add).not.toHaveBeenCalled();
  });

  it('keeps draining when one legacy item is not valid JSON', async () => {
    mockRedisService.popLegacyQueueItem.mockReset();
    mockRedisService.popLegacyQueueItem
      .mockResolvedValueOnce('not-json')
      .mockResolvedValueOnce(JSON.stringify({ notificationId: 2, appId: 20 }))
      .mockResolvedValueOnce(null);

    await processor.onModuleInit();
    expect(mockPushQueue.add).toHaveBeenCalledTimes(1);
    expect(mockPushQueue.add).toHaveBeenCalledWith('deliver-push', {
      notificationId: 2,
      appId: 20,
      targetUserIds: undefined,
    });
  });

  it('processes a push delivery job and reports progress', async () => {
    const job = {
      id: 'job_10',
      data: { notificationId: 1, appId: 10, targetUserIds: ['u1'] },
      attemptsMade: 0,
      updateProgress: jest.fn().mockResolvedValue(undefined),
    };

    const res = await processor.process(job as any);
    expect(job.updateProgress).toHaveBeenCalledWith(10);
    expect(mockPushDeliveryService.executePushDelivery).toHaveBeenCalledWith(
      1,
      10,
      ['u1'],
      undefined,
      undefined,
      undefined
    );
    expect(job.updateProgress).toHaveBeenCalledWith(100);
    expect(res).toEqual({ sent: 5, failed: 0 });
  });

  it('passes the deferred flag of a quiet-hours re-queue through', async () => {
    const job = {
      id: 'deferred-push-1-1700000000000',
      data: { notificationId: 1, appId: 10, targetDeviceIds: [3, 4], deferred: true },
      attemptsMade: 0,
      updateProgress: jest.fn().mockResolvedValue(undefined),
    };

    await processor.process(job as any);
    expect(mockPushDeliveryService.executePushDelivery).toHaveBeenCalledWith(
      1,
      10,
      undefined,
      undefined,
      [3, 4],
      true
    );
  });
});
