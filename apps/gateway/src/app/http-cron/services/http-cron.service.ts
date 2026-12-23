import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { CronJob, CronJobLog, User } from '@vibe-message/database';
import { ErrorCodes } from '@vibe-message/shared-constants';
import { Repository } from 'typeorm';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import type { CreateCronJobInput, UpdateCronJobInput } from '../types/http-cron.types';

import { HttpCronSchedulerService } from './http-cron-scheduler.service';

const clampTimeout = (seconds: number) => Math.max(5, Math.min(120, seconds));
const clampRetries = (retries: number) => Math.max(0, Math.min(3, retries));

/** CRUD of a user's scheduled HTTP cron jobs, kept in sync with their BullMQ schedulers. */
@Injectable()
export class HttpCronService {
  constructor(
    @InjectRepository(CronJob)
    private readonly cronJobRepo: Repository<CronJob>,
    @InjectRepository(CronJobLog)
    private readonly cronJobLogRepo: Repository<CronJobLog>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly scheduler: HttpCronSchedulerService,
    private readonly configService: ConfigService
  ) {}

  private validateUrl(url: string): string {
    if (!url || typeof url !== 'string') {
      throw CustomExceptionFactory.create(ErrorCodes.CRON_JOB_INVALID_URL);
    }
    const trimmed = url.trim();
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      throw CustomExceptionFactory.create(
        ErrorCodes.CRON_JOB_INVALID_URL,
        'Target URL must begin with http:// or https://'
      );
    }
    return trimmed;
  }

  private validateSchedule(schedule: string): string {
    if (!schedule || typeof schedule !== 'string') {
      throw CustomExceptionFactory.create(ErrorCodes.CRON_JOB_INVALID_SCHEDULE);
    }
    const trimmed = schedule.trim();
    const parts = trimmed.split(/\s+/);
    if (parts.length < 5 || parts.length > 6) {
      throw CustomExceptionFactory.create(
        ErrorCodes.CRON_JOB_INVALID_SCHEDULE,
        'Schedule must be a valid standard cron expression (e.g. "*/5 * * * *")'
      );
    }
    // Validate each cron field contains only allowed cron tokens/ranges.
    const fieldPattern =
      /^(\*|[0-9a-zA-Z]+)(-[0-9a-zA-Z]+)?(\/\d+)?(,(\*|[0-9a-zA-Z]+)(-[0-9a-zA-Z]+)?(\/\d+)?)*$/;
    if (parts.some((part) => !fieldPattern.test(part))) {
      throw CustomExceptionFactory.create(
        ErrorCodes.CRON_JOB_INVALID_SCHEDULE,
        'Schedule contains an invalid cron field'
      );
    }
    // Also reject obviously out-of-range numeric fields (minute/hour/dom/month/dow).
    const ranges =
      parts.length === 6
        ? [
            [0, 59],
            [0, 59],
            [0, 23],
            [1, 31],
            [1, 12],
            [0, 7],
          ]
        : [
            [0, 59],
            [0, 23],
            [1, 31],
            [1, 12],
            [0, 7],
          ];
    for (let i = 0; i < parts.length; i++) {
      const nums = parts[i].match(/\d+/g) ?? [];
      const [min, max] = ranges[i];
      for (const n of nums) {
        const val = Number(n);
        // Step values (/step) may be >= 1; skip upper-bound check only if preceded by '/'
        if (parts[i].includes(`/${n}`)) {
          if (val < 1 || val > max + 1) {
            throw CustomExceptionFactory.create(
              ErrorCodes.CRON_JOB_INVALID_SCHEDULE,
              'Schedule step value is out of range'
            );
          }
          continue;
        }
        if (val < min || val > max) {
          throw CustomExceptionFactory.create(
            ErrorCodes.CRON_JOB_INVALID_SCHEDULE,
            'Schedule field value is out of range'
          );
        }
      }
      if (
        /^[a-zA-Z]+$/.test(parts[i]) &&
        !/^(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC|SUN|MON|TUE|WED|THU|FRI|SAT)$/i.test(
          parts[i]
        )
      ) {
        throw CustomExceptionFactory.create(
          ErrorCodes.CRON_JOB_INVALID_SCHEDULE,
          `Invalid cron token "${parts[i]}"`
        );
      }
    }
    return trimmed;
  }

  private async findOwnedOrFail(id: number, userId: number): Promise<CronJob> {
    const job = await this.cronJobRepo.findOne({ where: { id, user_id: userId } });
    if (!job) {
      throw CustomExceptionFactory.create(
        ErrorCodes.CRON_JOB_NOT_FOUND,
        `Cron job #${id} not found`
      );
    }
    return job;
  }

  async findAll(userId: number): Promise<CronJob[]> {
    return this.cronJobRepo.find({ where: { user_id: userId }, order: { created_at: 'DESC' } });
  }

  async findOne(id: number, userId: number): Promise<CronJob> {
    return this.findOwnedOrFail(id, userId);
  }

  async create(userId: number, dto: CreateCronJobInput): Promise<CronJob> {
    const url = this.validateUrl(dto.url);
    const schedule = this.validateSchedule(dto.schedule);

    if (!dto.title || !dto.title.trim()) {
      throw CustomExceptionFactory.create(ErrorCodes.CRON_JOB_TITLE_REQUIRED);
    }

    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw CustomExceptionFactory.create(ErrorCodes.USER_NOT_FOUND);
    }

    const isSelfHosted = this.configService.get<boolean>('app.isSelfHosted') ?? false;
    if (user.cron_job_limit !== null && !isSelfHosted) {
      const currentCount = await this.cronJobRepo.count({ where: { user_id: userId } });
      if (currentCount >= user.cron_job_limit) {
        throw CustomExceptionFactory.create(
          ErrorCodes.CRON_JOB_LIMIT_REACHED,
          `You have reached your maximum limit of ${user.cron_job_limit} cron jobs. Please contact an administrator to increase your limit.`
        );
      }
    }

    const job = this.cronJobRepo.create({
      user_id: userId,
      title: dto.title.trim(),
      url,
      method: dto.method || 'GET',
      schedule,
      timezone: dto.timezone || 'UTC',
      headers: dto.headers || null,
      body: dto.body || null,
      timeout_seconds: dto.timeout_seconds ? clampTimeout(dto.timeout_seconds) : 30,
      retries: dto.retries !== undefined ? clampRetries(dto.retries) : 0,
      is_enabled: dto.is_enabled !== undefined ? dto.is_enabled : true,
      notify_on_failure: dto.notify_on_failure !== undefined ? dto.notify_on_failure : true,
    });

    const saved = await this.cronJobRepo.save(job);
    if (saved.is_enabled) {
      await this.scheduler.registerScheduler(saved);
    }
    return saved;
  }

  async update(id: number, userId: number, dto: UpdateCronJobInput): Promise<CronJob> {
    const job = await this.findOwnedOrFail(id, userId);

    if (dto.url !== undefined) {
      job.url = this.validateUrl(dto.url);
    }
    if (dto.title !== undefined) {
      if (!dto.title.trim()) {
        throw CustomExceptionFactory.create(
          ErrorCodes.CRON_JOB_TITLE_REQUIRED,
          'Title cannot be empty'
        );
      }
      job.title = dto.title.trim();
    }
    if (dto.method !== undefined) {
      job.method = dto.method;
    }
    if (dto.schedule !== undefined) {
      job.schedule = this.validateSchedule(dto.schedule);
    }
    if (dto.timezone !== undefined) {
      job.timezone = dto.timezone || 'UTC';
    }
    if (dto.headers !== undefined) {
      job.headers = dto.headers;
    }
    if (dto.body !== undefined) {
      job.body = dto.body;
    }
    if (dto.timeout_seconds !== undefined) {
      job.timeout_seconds = clampTimeout(dto.timeout_seconds);
    }
    if (dto.retries !== undefined) {
      job.retries = clampRetries(dto.retries);
    }
    if (dto.notify_on_failure !== undefined) {
      job.notify_on_failure = dto.notify_on_failure;
    }

    const wasEnabled = job.is_enabled;
    if (dto.is_enabled !== undefined) {
      job.is_enabled = dto.is_enabled;
    }

    const saved = await this.cronJobRepo.save(job);

    if (saved.is_enabled) {
      await this.scheduler.registerScheduler(saved);
    } else if (wasEnabled) {
      await this.scheduler.removeScheduler(saved.id);
    }
    return saved;
  }

  async toggleEnabled(id: number, userId: number): Promise<CronJob> {
    const job = await this.findOwnedOrFail(id, userId);

    job.is_enabled = !job.is_enabled;
    const saved = await this.cronJobRepo.save(job);

    if (saved.is_enabled) {
      await this.scheduler.registerScheduler(saved);
    } else {
      await this.scheduler.removeScheduler(saved.id);
    }
    return saved;
  }

  async delete(id: number, userId: number): Promise<{ success: boolean }> {
    const job = await this.findOwnedOrFail(id, userId);

    await this.scheduler.removeScheduler(job.id);
    await this.cronJobRepo.remove(job);
    return { success: true };
  }

  async runNow(id: number, userId: number): Promise<{ success: boolean; message: string }> {
    const job = await this.findOwnedOrFail(id, userId);

    await this.scheduler.triggerNow(job.id);
    return { success: true, message: 'Execution scheduled immediately' };
  }

  async getLogs(id: number, userId: number, limit = 50): Promise<CronJobLog[]> {
    await this.findOwnedOrFail(id, userId);

    return this.cronJobLogRepo.find({
      where: { cron_job_id: id },
      order: { triggered_at: 'DESC' },
      take: Math.max(1, Math.min(100, limit)),
    });
  }
}
