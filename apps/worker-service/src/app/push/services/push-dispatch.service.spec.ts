import { Notification } from '@vibe-message/database';
import { QueueNames } from '@vibe-message/queues';
import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

import { PushDispatchService } from './push-dispatch.service';

describe('PushDispatchService', () => {
  let service: PushDispatchService;

  const mockQueryRunner = {
    connect: jest.fn().mockResolvedValue(undefined),
    startTransaction: jest.fn().mockResolvedValue(undefined),
    commitTransaction: jest.fn().mockResolvedValue(undefined),
    rollbackTransaction: jest.fn().mockResolvedValue(undefined),
    release: jest.fn().mockResolvedValue(undefined),
    manager: {
      save: jest.fn((e) => Promise.resolve({ ...e, id: e.id || 1 })),
    },
  };

  const mockDataSource = { createQueryRunner: jest.fn(() => mockQueryRunner) };

  const mockNotificationRepo = {
    create: jest.fn((dto) => ({ ...dto, id: 1 })),
  };

  const mockPushQueue = {
    add: jest.fn().mockResolvedValue({ id: 'job_1' }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PushDispatchService,
        { provide: getRepositoryToken(Notification), useValue: mockNotificationRepo },
        { provide: DataSource, useValue: mockDataSource },
        { provide: getQueueToken(QueueNames.PUSH), useValue: mockPushQueue },
      ],
    }).compile();

    service = module.get(PushDispatchService);
  });

  it('stores an encrypted notification and enqueues immediate delivery', async () => {
    const res = await service.sendPushNotification(10, { title: 'Immediate Push', body: 'Body' }, [
      'u1',
    ]);
    expect(mockQueryRunner.manager.save).toHaveBeenCalled();
    const created = mockNotificationRepo.create.mock.calls[0][0];
    expect(created.payload_json).not.toContain('Immediate Push');
    expect(created.target_user_ids).toBe('["u1"]');
    expect(mockPushQueue.add).toHaveBeenCalledWith(
      'deliver-push',
      { notificationId: 1, appId: 10, targetUserIds: ['u1'] },
      { jobId: 'push-1' }
    );
    expect(res).toEqual({ notificationId: 1, sent: 0, failed: 0, queued: true });
  });

  it('enqueues a delayed job for a notification scheduled within 24 hours', async () => {
    const scheduledAt = new Date(Date.now() + 3600000);
    const res = await service.sendPushNotification(10, { title: 'Scheduled' }, ['u1'], scheduledAt);
    expect(mockPushQueue.add).toHaveBeenCalledWith(
      'deliver-push',
      expect.objectContaining({ appId: 10 }),
      expect.objectContaining({ jobId: 'scheduled-push-1', delay: expect.any(Number) })
    );
    expect(res.queued).toBe(true);
  });

  it('does not enqueue a notification scheduled beyond 24 hours', async () => {
    const scheduledAt = new Date(Date.now() + 48 * 3600000);
    const res = await service.sendPushNotification(10, { title: 'Far' }, undefined, scheduledAt);
    expect(mockPushQueue.add).not.toHaveBeenCalled();
    expect(res.queued).toBe(false);
  });

  it('rolls back on a database failure', async () => {
    mockQueryRunner.manager.save.mockRejectedValueOnce(new Error('DB failure'));
    await expect(service.sendPushNotification(10, { title: 'Fail' })).rejects.toThrow('DB failure');
    expect(mockQueryRunner.rollbackTransaction).toHaveBeenCalled();
  });
});
