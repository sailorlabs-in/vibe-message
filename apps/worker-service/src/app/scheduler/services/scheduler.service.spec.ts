import {
  App,
  DeviceToken,
  DripCampaign,
  DripSentLog,
  Notification,
  SystemSettings,
} from '@vibe-message/database';
import { QueueNames } from '@vibe-message/queues';
import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { PushDispatchService } from '../../push/services/push-dispatch.service';
import { SchedulerService } from './scheduler.service';

describe('SchedulerService', () => {
  let service: SchedulerService;

  const mockSystemSettingsRepo = {
    findOne: jest.fn().mockResolvedValue({ id: 1, default_retention_days: 14 }),
  };

  const mockAppRepo = {
    find: jest.fn().mockResolvedValue([
      { id: 1, retention_days: 7 },
      { id: 2, retention_days: null },
    ]),
  };

  const deleteQbs: any[] = [];
  const mockNotificationRepo = {
    createQueryBuilder: jest.fn(() => {
      const qb = {
        delete: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({ affected: 3 }),
        getMany: jest.fn().mockResolvedValue([
          { id: 1, app_id: 10, target_user_ids: '["u1"]', scheduled_at: new Date() },
          { id: 2, app_id: 11, target_user_ids: 'not-json', scheduled_at: new Date() },
        ]),
      };
      deleteQbs.push(qb);
      return qb;
    }),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };

  const mockDeviceTokenRepo = {
    createQueryBuilder: jest.fn(() => ({
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockImplementation(function (this: any, arg: unknown) {
        if (typeof arg === 'function') {
          arg({
            subQuery: () => ({
              select: jest.fn().mockReturnThis(),
              from: jest.fn().mockReturnThis(),
              where: jest.fn().mockReturnThis(),
              andWhere: jest.fn().mockReturnThis(),
              getQuery: jest.fn().mockReturnValue('(SELECT 1 FROM drip_sent_logs)'),
            }),
          });
        }
        return this;
      }),
      setParameter: jest.fn().mockReturnThis(),
      getRawMany: jest
        .fn()
        .mockResolvedValue([{ device_id: 1, external_user_id: 'u1', app_id: 10 }]),
    })),
  };

  const mockDripCampaignRepo = {
    createQueryBuilder: jest.fn(() => ({
      select: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([
        {
          campaign_id: 1,
          app_id: 10,
          step_id: 5,
          step_number: 1,
          delay_days: 0,
          step_time: '09:00',
          notification_payload_json: '{"title":"Hi"}',
        },
      ]),
    })),
  };

  const insertQb = {
    insert: jest.fn().mockReturnThis(),
    into: jest.fn().mockReturnThis(),
    values: jest.fn().mockReturnThis(),
    orIgnore: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  const mockDripSentLogRepo = {
    createQueryBuilder: jest.fn(() => insertQb),
  };

  const mockPushDispatchService = {
    sendPushNotification: jest.fn().mockResolvedValue({ notificationId: 10 }),
  };

  const mockPushQueue = {
    add: jest.fn().mockResolvedValue({ id: 'push_job_1' }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    deleteQbs.length = 0;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SchedulerService,
        { provide: PushDispatchService, useValue: mockPushDispatchService },
        { provide: getRepositoryToken(SystemSettings), useValue: mockSystemSettingsRepo },
        { provide: getRepositoryToken(App), useValue: mockAppRepo },
        { provide: getRepositoryToken(Notification), useValue: mockNotificationRepo },
        { provide: getRepositoryToken(DeviceToken), useValue: mockDeviceTokenRepo },
        { provide: getRepositoryToken(DripCampaign), useValue: mockDripCampaignRepo },
        { provide: getRepositoryToken(DripSentLog), useValue: mockDripSentLogRepo },
        { provide: getQueueToken(QueueNames.PUSH), useValue: mockPushQueue },
      ],
    }).compile();

    service = module.get(SchedulerService);
  });

  it('deletes expired notifications per app, falling back to the default retention', async () => {
    await expect(service.handleCleanup()).resolves.toBeUndefined();
    expect(mockAppRepo.find).toHaveBeenCalledWith({ select: ['id', 'retention_days'] });
    expect(deleteQbs).toHaveLength(2);
    expect(deleteQbs[0].andWhere).toHaveBeenCalledWith(
      `created_at < NOW() - INTERVAL '1 day' * :days`,
      { days: 7 }
    );
    expect(deleteQbs[1].andWhere).toHaveBeenCalledWith(
      `created_at < NOW() - INTERVAL '1 day' * :days`,
      { days: 14 }
    );
  });

  it('rethrows cleanup errors', async () => {
    mockAppRepo.find.mockRejectedValueOnce(new Error('DB down'));
    await expect(service.handleCleanup()).rejects.toThrow('DB down');
  });

  it('enqueues due scheduled notifications and sends drip steps', async () => {
    await expect(service.handleTimezoneScheduler()).resolves.toBeUndefined();

    expect(mockNotificationRepo.update).toHaveBeenCalledWith(1, {
      dispatched_at: expect.any(Date),
    });
    expect(mockPushQueue.add).toHaveBeenCalledWith(
      'deliver-push',
      { notificationId: 1, appId: 10, targetUserIds: ['u1'] },
      { jobId: 'scheduled-push-1' }
    );
    // invalid target_user_ids JSON falls back to "all subscribers"
    expect(mockPushQueue.add).toHaveBeenCalledWith(
      'deliver-push',
      { notificationId: 2, appId: 11, targetUserIds: undefined },
      { jobId: 'scheduled-push-2' }
    );

    expect(mockPushDispatchService.sendPushNotification).toHaveBeenCalledWith(10, { title: 'Hi' }, [
      'u1',
    ]);
    expect(insertQb.values).toHaveBeenCalledWith([{ drip_step_id: 5, device_token_id: 1 }]);
    expect(insertQb.orIgnore).toHaveBeenCalled();
  });

  it('keeps running the drip scheduler when the regular scheduler fails', async () => {
    mockNotificationRepo.createQueryBuilder.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    await expect(service.handleTimezoneScheduler()).resolves.toBeUndefined();
    expect(mockPushDispatchService.sendPushNotification).toHaveBeenCalled();
  });
});
