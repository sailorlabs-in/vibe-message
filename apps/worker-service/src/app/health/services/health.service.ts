import { RedisService } from '@vibe-message/redis';
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface DependencyCheck {
  status: 'ok' | 'error';
  latencyMs?: number;
  message?: string;
}

export interface WorkerHealthReport {
  status: 'ok' | 'degraded';
  checks: { database: DependencyCheck; redis: DependencyCheck };
  uptime: number;
  timestamp: string;
}

@Injectable()
export class HealthService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly redisService: RedisService
  ) {}

  async check(): Promise<WorkerHealthReport> {
    const [database, redis] = await Promise.all([this.checkDatabase(), this.checkRedis()]);
    const allOk = database.status === 'ok' && redis.status === 'ok';

    return {
      status: allOk ? 'ok' : 'degraded',
      checks: { database, redis },
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  private async checkDatabase(): Promise<DependencyCheck> {
    const start = Date.now();
    try {
      await this.dataSource.query('SELECT 1');
      return { status: 'ok', latencyMs: Date.now() - start };
    } catch (err: any) {
      return { status: 'error', message: err.message };
    }
  }

  private async checkRedis(): Promise<DependencyCheck> {
    try {
      const ping = await this.redisService.ping();
      return {
        status: ping.ok ? 'ok' : 'error',
        latencyMs: ping.latencyMs,
        ...(ping.error ? { message: ping.error } : {}),
      };
    } catch (err: any) {
      return { status: 'error', message: err.message };
    }
  }
}
