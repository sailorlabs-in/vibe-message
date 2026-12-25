import { App, User } from '@vibe-message/database';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { initServerClient } from 'vibe-message';

import { InternalNotificationService } from './internal-notification.service';

jest.mock('vibe-message', () => ({ initServerClient: jest.fn() }));

describe('InternalNotificationService', () => {
  let service: InternalNotificationService;

  const mockAppRepo = { findOne: jest.fn(), create: jest.fn(), save: jest.fn() };
  const mockUserRepo = { findOne: jest.fn() };
  const mockConfigService = { get: jest.fn().mockReturnValue('https://notify.example.com') };
  const notification = jest.fn().mockResolvedValue({ success: true });

  beforeEach(async () => {
    jest.clearAllMocks();
    (initServerClient as jest.Mock).mockReturnValue({ notification });

    const module = await Test.createTestingModule({
      providers: [
        InternalNotificationService,
        { provide: getRepositoryToken(App), useValue: mockAppRepo },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();
    service = module.get(InternalNotificationService);
  });

  it('sends through the internal app to the user email', async () => {
    mockAppRepo.findOne.mockResolvedValueOnce({ public_app_id: 'app_1', secret_key: 'sk_1' });
    mockUserRepo.findOne.mockResolvedValueOnce({ id: 7, email: 'owner@test.com' });

    await service.notifyUser(
      7,
      'Title',
      'Body',
      { type: 'cron_job_failure' },
      { click_action: '/cron-jobs', tag: 'cron-1', urgency: 'high', ttl: 60, collapseKey: 'cron-1' }
    );

    expect(mockAppRepo.findOne).toHaveBeenCalledWith({
      where: {
        name: 'Admin Panel Notifications',
        description: 'Internal app for admin panel notifications',
      },
    });
    expect(initServerClient).toHaveBeenCalledWith({
      baseUrl: 'https://notify.example.com',
      appId: 'app_1',
      secretKey: 'sk_1',
    });
    expect(notification).toHaveBeenCalledWith({
      notificationData: {
        title: 'Title',
        body: 'Body',
        icon: '/favicon.png',
        data: { type: 'cron_job_failure' },
        click_action: '/cron-jobs',
        tag: 'cron-1',
      },
      externalUsers: ['owner@test.com'],
      ttl: 60,
      urgency: 'high',
      collapseKey: 'cron-1',
    });
  });

  it('never creates the internal app when it is missing', async () => {
    mockAppRepo.findOne.mockResolvedValueOnce(null);
    await service.notifyUser(7, 'Title', 'Body');
    expect(mockAppRepo.create).not.toHaveBeenCalled();
    expect(mockAppRepo.save).not.toHaveBeenCalled();
    expect(initServerClient).not.toHaveBeenCalled();
  });

  it('does nothing when the user does not exist and swallows SDK errors', async () => {
    mockAppRepo.findOne.mockResolvedValue({ public_app_id: 'app_1', secret_key: 'sk_1' });
    mockUserRepo.findOne.mockResolvedValueOnce(null);
    await service.notifyUser(7, 'Title', 'Body');
    expect(initServerClient).not.toHaveBeenCalled();

    mockUserRepo.findOne.mockResolvedValueOnce({ id: 7, email: 'owner@test.com' });
    notification.mockRejectedValueOnce(new Error('network'));
    await expect(service.notifyUser(7, 'Title', 'Body')).resolves.toBeUndefined();
  });
});
