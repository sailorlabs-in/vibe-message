import { App, DeviceToken, Notification, NotificationLog } from '@vibe-message/database';
import { QueueNames } from '@vibe-message/queues';
import { RedisService } from '@vibe-message/redis';
import { WebPushService } from '@vibe-message/web-push';
import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

import { PushDeliveryService, toWebPushOptions } from './push-delivery.service';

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
    target_topics: null as string | null,
    target_properties: null as string | null,
    options_json: null as string | null,
    cancelled_at: null as Date | null,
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
    muted_until: null as Date | null,
  };

  const mockApp = {
    id: 10,
    quiet_hours_start: null as string | null,
    quiet_hours_end: null as string | null,
    frequency_cap_per_day: null as number | null,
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

  const mockAppRepo = { findOne: jest.fn() };

  const mockRedisClient = { incr: jest.fn(), expire: jest.fn().mockResolvedValue(1) };
  const mockRedisService = { client: mockRedisClient };
  const mockPushQueue = { add: jest.fn().mockResolvedValue({ id: 'job' }) };

  const mockDataSource = {
    getRepository: jest.fn((entity) => {
      if (entity === Notification) {
        return mockNotificationRepo;
      }
      if (entity === DeviceToken) {
        return mockDeviceRepo;
      }
      if (entity === App) {
        return mockAppRepo;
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
    mockAppRepo.findOne.mockResolvedValue({ ...mockApp });
    mockRedisClient.incr.mockResolvedValue(1);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PushDeliveryService,
        { provide: getRepositoryToken(NotificationLog), useValue: mockNotificationLogRepo },
        { provide: DataSource, useValue: mockDataSource },
        { provide: WebPushService, useValue: mockWebPushService },
        { provide: RedisService, useValue: mockRedisService },
        { provide: getQueueToken(QueueNames.PUSH), useValue: mockPushQueue },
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

  it('skips devices that already have a SENT, DELIVERED or SKIPPED log (job retry)', async () => {
    mockNotificationLogRepo.find.mockResolvedValueOnce([{ device_token_id: 1 }]);
    const res = await service.executePushDelivery(1, 10);
    expect(res).toEqual({ sent: 0, failed: 0 });
    expect(mockWebPushService.sendNotification).not.toHaveBeenCalled();
    const [{ where }] = mockNotificationLogRepo.find.mock.calls[0];
    expect(where.status.value).toEqual(['SENT', 'DELIVERED', 'SKIPPED']);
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

  describe('SDK 1.2 delivery rules', () => {
    const notificationWith = (extra: Record<string, unknown>) =>
      mockNotificationRepo.findOne.mockResolvedValueOnce({ ...mockNotification, ...extra });

    it('skips the whole job when the notification was cancelled', async () => {
      notificationWith({ cancelled_at: new Date() });
      const res = await service.executePushDelivery(1, 10);
      expect(res).toEqual({ sent: 0, failed: 0 });
      expect(mockNotificationRepo.update).not.toHaveBeenCalled();
      expect(mockDeviceRepo.createQueryBuilder).not.toHaveBeenCalled();
      expect(mockWebPushService.sendNotification).not.toHaveBeenCalled();
    });

    it('skips a cancelled notification even for a deferred re-queue', async () => {
      notificationWith({ cancelled_at: new Date(), dispatched_at: new Date() });
      const res = await service.executePushDelivery(1, 10, undefined, false, [1], true);
      expect(res).toEqual({ sent: 0, failed: 0 });
      expect(mockWebPushService.sendNotification).not.toHaveBeenCalled();
    });

    it('filters devices by target topics with an EXISTS clause', async () => {
      notificationWith({ target_topics: JSON.stringify(['news', 'sports']) });
      await service.executePushDelivery(1, 10);
      expect(deviceQb.andWhere).toHaveBeenCalledWith(
        'EXISTS (SELECT 1 FROM device_topics t WHERE t.device_token_id = dt.id AND t.topic IN (:...targetTopics))',
        { targetTopics: ['news', 'sports'] }
      );
    });

    it('filters devices by every property with parameterised keys', async () => {
      notificationWith({
        target_properties: JSON.stringify({ plan: ['pro', 'team'], beta: true, 'x"; DROP': 1 }),
      });
      await service.executePushDelivery(1, 10);
      expect(deviceQb.andWhere).toHaveBeenCalledWith(
        '(dt.properties ->> :propKey0) IN (:...propValues0)',
        { propKey0: 'plan', propValues0: ['pro', 'team'] }
      );
      expect(deviceQb.andWhere).toHaveBeenCalledWith(
        '(dt.properties ->> :propKey1) IN (:...propValues1)',
        { propKey1: 'beta', propValues1: ['true'] }
      );
      expect(deviceQb.andWhere).toHaveBeenCalledWith(
        '(dt.properties ->> :propKey2) IN (:...propValues2)',
        { propKey2: 'x"; DROP', propValues2: ['1'] }
      );
      const sql = deviceQb.andWhere.mock.calls.map(([clause]) => clause).join(' ');
      expect(sql).not.toContain('DROP');
    });

    it('matches nothing for an empty property value list', async () => {
      notificationWith({ target_properties: JSON.stringify({ plan: [] }) });
      await service.executePushDelivery(1, 10);
      expect(deviceQb.andWhere).toHaveBeenCalledWith('1 = 0');
    });

    it('adds no topic or property clause when the notification has none', async () => {
      await service.executePushDelivery(1, 10);
      const clauses = deviceQb.andWhere.mock.calls.map(([clause]) => clause);
      expect(clauses).toEqual(['dt.is_active = true']);
    });

    it('logs SKIPPED DEVICE_MUTED for a muted device and does not send', async () => {
      deviceQb.getMany.mockResolvedValueOnce([
        { ...mockDeviceToken, muted_until: new Date(Date.now() + 60 * 60 * 1000) },
      ]);
      const res = await service.executePushDelivery(1, 10);
      expect(res).toEqual({ sent: 0, failed: 0, skipped: 1 });
      expect(mockNotificationLogRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          notification_id: 1,
          device_token_id: 1,
          status: 'SKIPPED',
          error_message: 'DEVICE_MUTED',
        })
      );
      expect(mockWebPushService.sendNotification).not.toHaveBeenCalled();
    });

    it('sends to a device whose mute has expired', async () => {
      deviceQb.getMany.mockResolvedValueOnce([
        { ...mockDeviceToken, muted_until: new Date(Date.now() - 1000) },
      ]);
      const res = await service.executePushDelivery(1, 10);
      expect(res).toEqual({ sent: 1, failed: 0 });
    });

    describe('quiet hours', () => {
      beforeEach(() => {
        jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
        // 23:30 UTC = 05:00 IST next day, 18:30 New York
        jest.setSystemTime(new Date('2026-12-24T23:30:00Z'));
        mockAppRepo.findOne.mockResolvedValue({
          ...mockApp,
          quiet_hours_start: '22:00',
          quiet_hours_end: '07:00',
        });
      });

      afterEach(() => {
        jest.useRealTimers();
      });

      const device = (id: number, timezone: string) => ({
        ...mockDeviceToken,
        id,
        timezone,
        subscription_json: JSON.stringify({ endpoint: `https://push.example.com/${id}`, keys: {} }),
      });

      it('defers devices inside quiet hours, grouped by end instant, without logging them', async () => {
        deviceQb.getMany.mockResolvedValueOnce([
          device(1, 'UTC'),
          device(2, 'Asia/Kolkata'),
          device(3, 'America/New_York'),
          device(4, 'Etc/UTC'),
        ]);

        const res = await service.executePushDelivery(1, 10);

        expect(res).toEqual({ sent: 1, failed: 0, deferred: 3 });
        expect(mockWebPushService.sendNotification).toHaveBeenCalledTimes(1);
        const loggedDevices = mockNotificationLogRepo.create.mock.calls.map(
          ([dto]) => dto.device_token_id
        );
        expect(loggedDevices).toEqual([3]);

        const utcEnd = new Date('2026-12-25T07:00:00Z').getTime();
        const istEnd = new Date('2026-12-25T01:30:00Z').getTime();
        expect(mockPushQueue.add).toHaveBeenCalledTimes(2);
        expect(mockPushQueue.add).toHaveBeenCalledWith(
          'deliver-push',
          { notificationId: 1, appId: 10, targetDeviceIds: [1, 4], deferred: true },
          { delay: utcEnd - Date.now(), jobId: `deferred-push-1-${utcEnd}` }
        );
        expect(mockPushQueue.add).toHaveBeenCalledWith(
          'deliver-push',
          { notificationId: 1, appId: 10, targetDeviceIds: [2], deferred: true },
          { delay: istEnd - Date.now(), jobId: `deferred-push-1-${istEnd}` }
        );
      });

      it('lets high-urgency pushes bypass quiet hours and the frequency cap', async () => {
        notificationWith({ options_json: JSON.stringify({ urgency: 'high' }) });
        const res = await service.executePushDelivery(1, 10);
        expect(res).toEqual({ sent: 1, failed: 0 });
        expect(mockPushQueue.add).not.toHaveBeenCalled();
        expect(mockAppRepo.findOne).not.toHaveBeenCalled();
        expect(mockRedisClient.incr).not.toHaveBeenCalled();
      });

      it('delivers a deferred re-queue even though the push was already dispatched', async () => {
        notificationWith({ scheduled_at: new Date(), dispatched_at: new Date() });
        const res = await service.executePushDelivery(1, 10, undefined, false, [1], true);
        expect(res).toEqual({ sent: 1, failed: 0 });
        expect(mockPushQueue.add).not.toHaveBeenCalled();
        expect(deviceQb.andWhere).toHaveBeenCalledWith('dt.id IN (:...targetDeviceIds)', {
          targetDeviceIds: [1],
        });
      });

      it('applies a muted check before quiet hours', async () => {
        deviceQb.getMany.mockResolvedValueOnce([
          { ...device(1, 'UTC'), muted_until: new Date(Date.now() + 60_000) },
        ]);
        const res = await service.executePushDelivery(1, 10);
        expect(res).toEqual({ sent: 0, failed: 0, skipped: 1 });
        expect(mockPushQueue.add).not.toHaveBeenCalled();
      });
    });

    describe('frequency cap', () => {
      beforeEach(() => {
        mockAppRepo.findOne.mockResolvedValue({ ...mockApp, frequency_cap_per_day: 2 });
      });

      it('counts the push on the device local-day key with a 48 h expiry', async () => {
        mockRedisClient.incr.mockResolvedValueOnce(1);
        const res = await service.executePushDelivery(1, 10);
        expect(res).toEqual({ sent: 1, failed: 0 });
        expect(mockRedisClient.incr).toHaveBeenCalledWith(
          expect.stringMatching(/^push:fcap:1:\d{4}-\d{2}-\d{2}$/)
        );
        expect(mockRedisClient.expire).toHaveBeenCalledWith(expect.any(String), 172800);
      });

      it('sends while under the cap without resetting the expiry', async () => {
        mockRedisClient.incr.mockResolvedValueOnce(2);
        const res = await service.executePushDelivery(1, 10);
        expect(res).toEqual({ sent: 1, failed: 0 });
        expect(mockRedisClient.expire).not.toHaveBeenCalled();
      });

      it('logs SKIPPED FREQUENCY_CAPPED once over the cap', async () => {
        mockRedisClient.incr.mockResolvedValueOnce(3);
        const res = await service.executePushDelivery(1, 10);
        expect(res).toEqual({ sent: 0, failed: 0, skipped: 1 });
        expect(mockNotificationLogRepo.save).toHaveBeenCalledWith(
          expect.objectContaining({ status: 'SKIPPED', error_message: 'FREQUENCY_CAPPED' })
        );
        expect(mockWebPushService.sendNotification).not.toHaveBeenCalled();
      });

      it('fails open when Redis is unavailable', async () => {
        mockRedisClient.incr.mockRejectedValueOnce(new Error('redis down'));
        const res = await service.executePushDelivery(1, 10);
        expect(res).toEqual({ sent: 1, failed: 0 });
      });

      it('does not count against the cap when no cap is set', async () => {
        mockAppRepo.findOne.mockResolvedValue({ ...mockApp });
        await service.executePushDelivery(1, 10);
        expect(mockRedisClient.incr).not.toHaveBeenCalled();
      });
    });

    it('passes the stored delivery options to web-push', async () => {
      notificationWith({
        options_json: JSON.stringify({ ttl: 3600, urgency: 'low', collapseKey: 'score' }),
      });
      await service.executePushDelivery(1, 10);
      const [, , options] = mockWebPushService.sendNotification.mock.calls[0];
      expect(options).toEqual({ TTL: 3600, urgency: 'low', topic: 'score' });
    });

    it('sends no transport options when none are stored', async () => {
      await service.executePushDelivery(1, 10);
      const [, , options] = mockWebPushService.sendNotification.mock.calls[0];
      expect(options).toEqual({});
    });

    it('keeps rich payload fields and injects notificationLogId', async () => {
      notificationWith({
        payload_json: JSON.stringify({
          title: 'Rich',
          body: 'Body',
          image: 'https://cdn.example.com/a.png',
          actions: [{ action: 'open', title: 'Open' }],
        }),
      });
      await service.executePushDelivery(1, 10);
      const [, payload] = mockWebPushService.sendNotification.mock.calls[0];
      expect(JSON.parse(payload)).toEqual({
        title: 'Rich',
        body: 'Body',
        image: 'https://cdn.example.com/a.png',
        actions: [{ action: 'open', title: 'Open' }],
        notificationLogId: 50,
      });
    });
  });

  describe('toWebPushOptions', () => {
    it('maps ttl, urgency and collapseKey and drops invalid values', () => {
      expect(toWebPushOptions(null)).toEqual({});
      expect(toWebPushOptions({ ttl: 0 })).toEqual({ TTL: 0 });
      expect(toWebPushOptions({ ttl: -5, urgency: 'high' })).toEqual({ urgency: 'high' });
      expect(toWebPushOptions({ collapseKey: 'k' })).toEqual({ topic: 'k' });
    });
  });
});
