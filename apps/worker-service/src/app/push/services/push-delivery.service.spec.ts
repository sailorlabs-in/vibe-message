import { DeviceToken, Notification, NotificationLog } from '@vibe-message/database';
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
    scheduled_at: null as Date | null,
    target_user_ids: null,
    dispatched_at: null as Date | null,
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

  const deviceQb = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getMany: jest.fn(),
  };

  const mockNotificationRepo = {
    findOne: jest.fn(),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };

  const mockDeviceRepo = {
    createQueryBuilder: jest.fn(() => deviceQb),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };

  const sentUpdateQb = {
    update: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue({ affected: 1 }),
  };

  const mockNotificationLogRepo = {
    create: jest.fn((dto) => ({ ...dto })),
    save: jest.fn((e) => Promise.resolve({ ...e, id: 50 })),
    find: jest.fn(),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    createQueryBuilder: jest.fn(() => sentUpdateQb),
  };

  const mockDataSource = {
    getRepository: jest.fn((entity) => {
      if (entity === Notification) {
        return mockNotificationRepo;
      }
      if (entity === DeviceToken) {
        return mockDeviceRepo;
      }
      throw new Error('unexpected repository');
    }),
  };

  const mockWebPushService = {
    sendNotification: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockWebPushService.sendNotification.mockResolvedValue({});
    mockNotificationRepo.findOne.mockResolvedValue({ ...mockNotification });
    deviceQb.getMany.mockResolvedValue([mockDeviceToken]);
    mockNotificationLogRepo.find.mockResolvedValue([]);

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
    mockNotificationRepo.findOne.mockResolvedValueOnce(null);
    const res = await service.executePushDelivery(99, 10);
    expect(res).toEqual({ sent: 0, failed: 0 });
    expect(mockWebPushService.sendNotification).not.toHaveBeenCalled();
  });

  it('skips a scheduled notification that was already dispatched', async () => {
    mockNotificationRepo.findOne.mockResolvedValueOnce({
      ...mockNotification,
      scheduled_at: new Date(),
      dispatched_at: new Date(),
    });
    const res = await service.executePushDelivery(1, 10);
    expect(res).toEqual({ sent: 0, failed: 0 });
    expect(mockWebPushService.sendNotification).not.toHaveBeenCalled();
  });

  it('delivers a scheduled notification the minute scheduler has just claimed', async () => {
    mockNotificationRepo.findOne.mockResolvedValueOnce({
      ...mockNotification,
      scheduled_at: new Date(),
      dispatched_at: new Date(),
    });
    const res = await service.executePushDelivery(1, 10, undefined, true);
    expect(res).toEqual({ sent: 1, failed: 0 });
    expect(mockNotificationRepo.update).not.toHaveBeenCalled();
  });

  it('marks an undispatched notification as dispatched', async () => {
    await service.executePushDelivery(1, 10);
    expect(mockNotificationRepo.update).toHaveBeenCalledWith(1, {
      dispatched_at: expect.any(Date),
    });
  });

  it('returns sent: 0 when no active devices are found', async () => {
    deviceQb.getMany.mockResolvedValueOnce([]);
    const res = await service.executePushDelivery(1, 10);
    expect(res).toEqual({ sent: 0, failed: 0 });
  });

  it('filters devices by target external user ids', async () => {
    await service.executePushDelivery(1, 10, ['u1']);
    expect(deviceQb.andWhere).toHaveBeenCalledWith('dt.external_user_id IN (:...targetUserIds)', {
      targetUserIds: ['u1'],
    });
  });

  it('limits delivery to the given device ids (drip steps)', async () => {
    await service.executePushDelivery(1, 10, ['u1'], false, [1]);
    expect(deviceQb.andWhere).toHaveBeenCalledWith('dt.id IN (:...targetDeviceIds)', {
      targetDeviceIds: [1],
    });
  });

  it('sends once per browser when several users registered the same subscription', async () => {
    const shared = (id: number, user: string, updatedAt: string) => ({
      ...mockDeviceToken,
      id,
      external_user_id: user,
      updated_at: new Date(updatedAt),
    });
    deviceQb.getMany.mockResolvedValueOnce([
      shared(30, 'first@example.com', '2026-12-23T03:49:50Z'),
      shared(31, 'second@example.com', '2026-12-23T03:51:35Z'),
      {
        ...mockDeviceToken,
        id: 32,
        subscription_json: JSON.stringify({ endpoint: 'https://push.example.com/other', keys: {} }),
      },
    ]);

    const res = await service.executePushDelivery(1, 10);

    expect(res).toEqual({ sent: 2, failed: 0 });
    expect(mockWebPushService.sendNotification).toHaveBeenCalledTimes(2);
    const loggedDevices = mockNotificationLogRepo.create.mock.calls.map(
      ([dto]) => dto.device_token_id
    );
    expect(loggedDevices.sort()).toEqual([31, 32]);
  });

  it('retries a transient server error (status 500) and then succeeds', async () => {
    const retryableErr: any = new Error('Server error');
    retryableErr.statusCode = 500;
    mockWebPushService.sendNotification
      .mockRejectedValueOnce(retryableErr)
      .mockResolvedValueOnce({});

    const res = await service.executePushDelivery(1, 10);
    expect(res.sent).toBe(1);
    expect(mockWebPushService.sendNotification).toHaveBeenCalledTimes(2);
  }, 15000);

  it('propagates a fatal database error so BullMQ can retry the job', async () => {
    mockNotificationRepo.findOne.mockRejectedValueOnce(new Error('Fatal DB crash'));
    await expect(service.executePushDelivery(1, 10)).rejects.toThrow('Fatal DB crash');
  });

  it('saves a PENDING log before sending and injects its id into the payload', async () => {
    const res = await service.executePushDelivery(1, 10, ['u1']);
    expect(res).toEqual({ sent: 1, failed: 0 });

    expect(mockNotificationLogRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ notification_id: 1, device_token_id: 1, status: 'PENDING' })
    );
    const [subscription, payload] = mockWebPushService.sendNotification.mock.calls[0];
    expect(subscription.endpoint).toBe('https://push.example.com');
    expect(JSON.parse(payload)).toEqual({ title: 'Test', body: 'Hello', notificationLogId: 50 });
  });

  it('only advances PENDING to SENT so an early DELIVERED receipt is kept', async () => {
    await service.executePushDelivery(1, 10);
    expect(sentUpdateQb.set).toHaveBeenCalledWith({ status: 'SENT', sent_at: expect.any(Date) });
    expect(sentUpdateQb.where).toHaveBeenCalledWith('id = :id AND status = :pending', {
      id: 50,
      pending: 'PENDING',
    });
  });

  it('skips devices that already have a SENT or DELIVERED log (job retry)', async () => {
    mockNotificationLogRepo.find.mockResolvedValueOnce([{ device_token_id: 1 }]);
    const res = await service.executePushDelivery(1, 10);
    expect(res).toEqual({ sent: 0, failed: 0 });
    expect(mockWebPushService.sendNotification).not.toHaveBeenCalled();
  });

  it.each([410, 404])(
    'marks the device inactive on %i and records a failed log',
    async (statusCode) => {
      const goneError: any = new Error('Subscription expired');
      goneError.statusCode = statusCode;
      mockWebPushService.sendNotification.mockRejectedValueOnce(goneError);

      const res = await service.executePushDelivery(1, 10);
      expect(res.failed).toBe(1);
      expect(mockDeviceRepo.update).toHaveBeenCalledWith(1, { is_active: false });
      expect(mockNotificationLogRepo.update).toHaveBeenCalledWith(
        50,
        expect.objectContaining({
          status: 'FAILED',
          error_message: 'SUBSCRIPTION_EXPIRED: Subscription expired',
        })
      );
    }
  );

  it('keeps the device active on a permanent non-gone error', async () => {
    const badRequest: any = new Error('Bad payload');
    badRequest.statusCode = 400;
    mockWebPushService.sendNotification.mockRejectedValueOnce(badRequest);

    const res = await service.executePushDelivery(1, 10);
    expect(res.failed).toBe(1);
    expect(mockDeviceRepo.update).not.toHaveBeenCalled();
    expect(mockNotificationLogRepo.update).toHaveBeenCalledWith(
      50,
      expect.objectContaining({ error_message: 'PERMANENT_ERROR: Bad payload' })
    );
  });
});
