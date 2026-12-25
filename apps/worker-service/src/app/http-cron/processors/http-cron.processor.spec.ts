import { CronJob, CronJobLog } from '@vibe-message/database';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { InternalNotificationService } from '../../notifications/services/internal-notification.service';
import { HttpCronProcessor } from './http-cron.processor';

describe('HttpCronProcessor', () => {
  let processor: HttpCronProcessor;

  const mockCronJob = {
    id: 1,
    user_id: 10,
    title: 'Test Cron',
    url: 'https://example.com/api',
    method: 'POST',
    schedule: '* * * * *',
    timezone: 'UTC',
    headers: { 'X-Auth': 'token' },
    body: JSON.stringify({ key: 'val' }),
    timeout_seconds: 5,
    retries: 1,
    is_enabled: true,
    notify_on_failure: true,
    last_run_at: null,
    last_status: null,
    last_status_code: null,
    last_duration_ms: null,
    consecutive_failures: 0,
  };

  const mockCronJobRepo = {
    findOne: jest.fn(),
    save: jest.fn((j) => Promise.resolve(j)),
  };

  const mockCronJobLogRepo = {
    create: jest.fn((dto) => ({ ...dto, id: 100 })),
    save: jest.fn((l) => Promise.resolve(l)),
  };

  const mockInternalNotificationService = {
    notifyUser: jest.fn().mockResolvedValue(undefined),
  };

  const originalFetch = global.fetch;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HttpCronProcessor,
        { provide: getRepositoryToken(CronJob), useValue: mockCronJobRepo },
        { provide: getRepositoryToken(CronJobLog), useValue: mockCronJobLogRepo },
        { provide: InternalNotificationService, useValue: mockInternalNotificationService },
      ],
    }).compile();

    processor = module.get(HttpCronProcessor);
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('skips execution if the cron job is not found', async () => {
    mockCronJobRepo.findOne.mockResolvedValueOnce(null);
    const res = await processor.process({ data: { cronJobId: 99 } } as any);
    expect(res).toEqual({ skipped: true, reason: 'NOT_FOUND' });
  });

  it('skips a scheduled tick if the cron job is disabled and not manual', async () => {
    mockCronJobRepo.findOne.mockResolvedValueOnce({ ...mockCronJob, is_enabled: false });
    const res = await processor.process({ data: { cronJobId: 1, isManual: false } } as any);
    expect(res).toEqual({ skipped: true, reason: 'PAUSED' });
  });

  it('executes successfully when fetch returns 200', async () => {
    mockCronJobRepo.findOne.mockResolvedValueOnce({ ...mockCronJob, consecutive_failures: 3 });

    const mockHeaders = new Map<string, string>([['content-type', 'application/json']]);
    global.fetch = jest.fn().mockResolvedValueOnce({
      status: 200,
      headers: mockHeaders,
      text: jest.fn().mockResolvedValueOnce('OK'),
    });

    const res = await processor.process({ data: { cronJobId: 1, isManual: true } } as any);
    expect(res).toEqual({ success: true, statusCode: 200, durationMs: expect.any(Number) });

    const [url, options] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('https://example.com/api');
    expect(options.body).toBe(JSON.stringify({ key: 'val' }));
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(options.headers['X-Auth']).toBe('token');

    expect(mockCronJobLogRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'SUCCESS', is_manual: true, response_body: 'OK' })
    );
    expect(mockCronJobRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ last_status: 'SUCCESS', consecutive_failures: 0 })
    );
    expect(mockInternalNotificationService.notifyUser).not.toHaveBeenCalled();
  });

  it('logs a failure and notifies the owner when fetch fails', async () => {
    mockCronJobRepo.findOne.mockResolvedValueOnce({ ...mockCronJob, retries: 0 });

    global.fetch = jest.fn().mockRejectedValueOnce(new Error('Network error'));

    const res = await processor.process({ data: { cronJobId: 1, isManual: false } } as any);
    expect(res.success).toBe(false);
    expect(res.statusCode).toBe(0);
    expect(mockCronJobRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ last_status: 'FAILURE', consecutive_failures: 1 })
    );
    expect(mockInternalNotificationService.notifyUser).toHaveBeenCalledWith(
      10,
      expect.stringContaining('Cron Job Alert'),
      expect.stringContaining('failed (Network error)'),
      expect.objectContaining({ type: 'cron_job_failure', cronJobId: 1 }),
      expect.objectContaining({
        click_action: '/cron-jobs?logs=1',
        tag: 'cron-failure-1',
        collapseKey: 'cron-failure-1',
        urgency: 'high',
      })
    );
  });

  it('retries a failing HTTP status up to the configured retries', async () => {
    mockCronJobRepo.findOne.mockResolvedValueOnce({ ...mockCronJob, retries: 1 });
    const failing = {
      status: 500,
      headers: new Map<string, string>(),
      text: jest.fn().mockResolvedValue('err'),
    };
    global.fetch = jest.fn().mockResolvedValue(failing);

    const res = await processor.process({ data: { cronJobId: 1 } } as any);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(res.success).toBe(false);
    expect(res.statusCode).toBe(500);
    expect(mockInternalNotificationService.notifyUser).toHaveBeenCalledWith(
      10,
      expect.any(String),
      expect.stringContaining('HTTP 500'),
      expect.any(Object),
      expect.any(Object)
    );
  });
});
