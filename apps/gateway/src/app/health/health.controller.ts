import { InjectQueue } from '@nestjs/bullmq';
import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { DatabaseService } from '@vibe-message/database';
import { QueueNames } from '@vibe-message/queues';
import { RedisService } from '@vibe-message/redis';
import { Queue } from 'bullmq';
import * as os from 'os';

interface HealthCheck {
  status: 'ok' | 'error' | 'degraded';
  [key: string]: unknown;
}

/** GET /health: database, Redis, queues and process info (public, not throttled). */
@SkipThrottle()
@ApiTags('Health')
@Controller('health')
export class HealthController {
  private readonly startedAt = new Date();

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly redisService: RedisService,
    @InjectQueue(QueueNames.PUSH) private readonly pushQueue: Queue,
    @InjectQueue(QueueNames.SCHEDULER_CRON) private readonly cronQueue: Queue
  ) {}

  @Get()
  @ApiOperation({ summary: 'Check backend health status' })
  async check() {
    const checks: Record<string, HealthCheck> = {};

    const db = await this.databaseService.ping();
    checks.database = db.ok ? { status: 'ok' } : { status: 'error', message: db.error };

    try {
      const redisPing = await this.redisService.ping();
      checks.redis = {
        status: redisPing.ok ? 'ok' : 'error',
        latencyMs: redisPing.latencyMs,
        ...(redisPing.error ? { message: redisPing.error } : {}),
      };
    } catch (err) {
      checks.redis = { status: 'error', message: errorMessage(err) };
    }

    let activeCronSchedules: { name: string; pattern?: string | null; next: string | null }[] = [];
    try {
      const [pushCounts, cronSchedulers] = await Promise.all([
        this.pushQueue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed'),
        this.cronQueue.getJobSchedulers(),
      ]);
      activeCronSchedules = cronSchedulers.map((r) => ({
        name: r.name,
        pattern: r.pattern,
        next: r.next ? new Date(r.next).toISOString() : null,
      }));
      checks.queues = { status: 'ok', pushNotification: pushCounts, activeCronSchedules };
    } catch (err) {
      checks.queues = { status: 'error', message: errorMessage(err) };
    }

    const uptimeSeconds = Math.floor((Date.now() - this.startedAt.getTime()) / 1000);
    checks.server = {
      status: 'ok',
      uptime: uptimeSeconds,
      uptimeHuman: formatUptime(uptimeSeconds),
      startedAt: this.startedAt.toISOString(),
      nodeVersion: process.version,
      platform: process.platform,
      memory: {
        usedMB: Math.round(process.memoryUsage().rss / 1024 / 1024),
        totalMB: Math.round(os.totalmem() / 1024 / 1024),
      },
    };

    checks.scheduler = {
      status: checks.queues.status === 'ok' ? 'ok' : 'degraded',
      engine: 'BullMQ',
      repeatableCount: activeCronSchedules.length,
    };

    const allOk = Object.values(checks).every((c) => c.status === 'ok');

    return {
      success: true,
      data: {
        status: allOk ? 'ok' : 'degraded',
        checks,
        timestamp: new Date().toISOString(),
      },
    };
  }
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [d && `${d}d`, h && `${h}h`, m && `${m}m`, `${s}s`].filter(Boolean).join(' ');
}
