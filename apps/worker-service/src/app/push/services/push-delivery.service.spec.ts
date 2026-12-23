import { DeviceToken, NotificationLog } from '@vibe-message/database';
import { WebPushService } from '@vibe-message/web-push';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

import { PushDeliveryService } from './push-delivery.service';

describe('PushDeliveryService', () => {
  let service: PushDeliveryService;

  const mockNotification = {
    id: 1,
    app_id: 10,
    payload_json: '{"title":"Test","body":"Hello"}',
    is_silent: false,
    scheduled_at: null,
    target_user_ids: null,
    dispatched_at: null,
    created_at: new Date(),
  };

  const mockDeviceToken = {
    id: 1,
    app_id: 10,
    external_user_id: 'u1',
    subscription_json: JSON.stringify({
      endpoint: 'https://push.example.com',
      keys: { p256dh: 'pk', auth: 'auth' },
    }),
    timezone: 'UTC',
    is_active: true,
  };

  const mockQueryRunner = {
    connect: jest.fn().mockResolvedValue(undefined),
    startTransaction: jest.fn().mockResolvedValue(undefined),
    commitTransaction: jest.fn().mockResolvedValue(undefined),
    rollbackTransaction: jest.fn().mockResolvedValue(undefined),
    release: jest.fn().mockResolvedValue(undefined),
    manager: {
      save: jest.fn((e) => Promise.resolve({ ...e, id: e.id || 1 })),
      findOne: jest.fn(),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([mockDeviceToken]),
      })),
    },
  };

  const mockDataSource = {
    createQueryRunner: jest.fn(() => mockQueryRunner),
  };

  const mockNotificationLogRepo = {
    create: jest.fn((dto) => ({ ...dto, id: 50 })),
  };

  const mockWebPushService = {
    sendNotification: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockWebPushService.sendNotification.mockResolvedValue({});

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PushDeliveryService,
        { provide: getRepositoryToken(NotificationLog), useValue: mockNotificationLogRepo },
        { provide: DataSource, useValue: mockDataSource },
        { provide: WebPushService, useValue: mockWebPushService },
      ],
    }).compile();

    service = module.get(PushDeliveryService);
  });

  it('returns sent: 0 if the notification is not in the DB', async () => {
    mockQueryRunner.manager.findOne.mockResolvedValueOnce(null);
    const res = await service.executePushDelivery(99, 10);
    expect(res).toEqual({ sent: 0, failed: 0 });
    expect(mockQueryRunner.commitTransaction).toHaveBeenCalled();
  });

  it('skips a scheduled notification that was already dispatched', async () => {
    mockQueryRunner.manager.findOne.mockResolvedValueOnce({
      ...mockNotification,
      scheduled_at: new Date(),
      dispatched_at: new Date(),
    });
    const res = await service.executePushDelivery(1, 10);
    expect(res).toEqual({ sent: 0, failed: 0 });
    expect(mockWebPushService.sendNotification).not.toHaveBeenCalled();
  });

  it('returns sent: 0 when no active devices are found', async () => {
    mockQueryRunner.manager.findOne.mockResolvedValueOnce({ ...mockNotification });
    const qb = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValueOnce([]),
    };
    mockQueryRunner.manager.createQueryBuilder.mockReturnValueOnce(qb as any);

    const res = await service.executePushDelivery(1, 10);
    expect(res).toEqual({ sent: 0, failed: 0 });
  });

  it('retries a transient server error (status 500) and then succeeds', async () => {
    mockQueryRunner.manager.findOne.mockResolvedValueOnce({ ...mockNotification });
    const retryableErr: any = new Error('Server error');
    retryableErr.statusCode = 500;

    mockWebPushService.sendNotification
      .mockRejectedValueOnce(retryableErr)
      .mockResolvedValueOnce({});

    const res = await service.executePushDelivery(1, 10);
    expect(res.sent).toBe(1);
    expect(mockWebPushService.sendNotification).toHaveBeenCalledTimes(2);
  }, 15000);

  it('rolls back the transaction on a fatal delivery error', async () => {
    mockQueryRunner.manager.findOne.mockRejectedValueOnce(new Error('Fatal DB crash'));
    await expect(service.executePushDelivery(1, 10)).rejects.toThrow('Fatal DB crash');
    expect(mockQueryRunner.rollbackTransaction).toHaveBeenCalled();
    expect(mockQueryRunner.release).toHaveBeenCalled();
  });

  it('sends web push notifications with the log id injected into the payload', async () => {
    mockQueryRunner.manager.findOne.mockResolvedValueOnce({ ...mockNotification });

    const res = await service.executePushDelivery(1, 10, ['u1']);
    expect(res).toEqual({ sent: 1, failed: 0 });

    const [subscription, payload] = mockWebPushService.sendNotification.mock.calls[0];
    expect(subscription.endpoint).toBe('https://push.example.com');
    expect(JSON.parse(payload)).toEqual({ title: 'Test', body: 'Hello', notificationLogId: 50 });
  });

  it('marks the device inactive on 410 Gone and records a failed log', async () => {
    mockQueryRunner.manager.findOne.mockResolvedValueOnce({ ...mockNotification });
    const goneError: any = new Error('Subscription expired');
    goneError.statusCode = 410;
    mockWebPushService.sendNotification.mockRejectedValueOnce(goneError);

    const res = await service.executePushDelivery(1, 10);
    expect(res.failed).toBe(1);
    expect(mockQueryRunner.manager.update).toHaveBeenCalledWith(DeviceToken, 1, {
      is_active: false,
    });
    expect(mockQueryRunner.manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'FAILED',
        error_message: 'SUBSCRIPTION_EXPIRED: Subscription expired',
      })
    );
  });
});
