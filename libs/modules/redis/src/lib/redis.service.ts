import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { RedisConfig } from '@vibe-message/config';
import { Redis, type RedisOptions } from 'ioredis';

import { LEGACY_PUSH_QUEUE_KEY } from './redis.constants';

const retryStrategy = (times: number): number => Math.min(times * 100, 3000);

export interface RedisPingResult {
  ok: boolean;
  latencyMs: number;
  error?: string;
}

/**
 * Shared Redis connection (cache, rate limiting, reset tokens, VAPID keys).
 * BullMQ opens its own connections from `getBullMqConnectionOptions()`.
 */
@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly config: RedisConfig;
  public readonly client: Redis;

  constructor(configService: ConfigService) {
    this.config = configService.getOrThrow<RedisConfig>('redis');
    const options = this.buildClientOptions();

    if (this.config.url) {
      this.logger.log('Connecting to Redis via REDIS_URL');
      this.client = new Redis(this.config.url, options);
    } else {
      this.logger.log(
        `Connecting to Redis at ${options.host}:${options.port} (db: ${options.db ?? 0})`
      );
      this.client = new Redis(options);
    }

    this.client.on('connect', () => {
      this.logger.log('Redis client connected');
    });
    this.client.on('error', (err: Error) => {
      this.logger.error(`Redis client error: ${err.message}`);
    });
  }

  private buildClientOptions(): RedisOptions {
    const { host, port, password, username, db, tls, keyPrefix } = this.config;
    return {
      host,
      port,
      password,
      username,
      db,
      maxRetriesPerRequest: null, // Required for blocking commands
      enableReadyCheck: true,
      retryStrategy,
      ...(tls ? { tls: {} } : {}),
      ...(keyPrefix ? { keyPrefix } : {}),
    };
  }

  /**
   * Connection options for BullMQ (`BullModule.forRootAsync`). Uses REDIS_URL
   * when set. The key prefix is not applied: queue keys stay `bull:<queue>`.
   */
  getBullMqConnectionOptions(): RedisOptions {
    const base: RedisOptions = {
      host: this.config.host,
      port: this.config.port,
      password: this.config.password,
      username: this.config.username,
      db: this.config.db,
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      retryStrategy,
      ...(this.config.tls ? { tls: {} } : {}),
    };

    if (!this.config.url) {
      return base;
    }

    const url = new URL(this.config.url);
    const db = url.pathname.length > 1 ? parseInt(url.pathname.slice(1), 10) : base.db;
    return {
      ...base,
      host: url.hostname || base.host,
      port: url.port ? parseInt(url.port, 10) : base.port,
      username: url.username ? decodeURIComponent(url.username) : base.username,
      password: url.password ? decodeURIComponent(url.password) : base.password,
      db: Number.isNaN(db) ? base.db : db,
      ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
    };
  }

  /** Pings Redis and measures latency. Never throws. */
  async ping(): Promise<RedisPingResult> {
    const start = Date.now();
    try {
      const response = await this.client.ping();
      return { ok: response === 'PONG', latencyMs: Date.now() - start };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /** Length of the legacy list queue (0 on error). */
  async getLegacyQueueLength(): Promise<number> {
    try {
      return await this.client.llen(LEGACY_PUSH_QUEUE_KEY);
    } catch {
      return 0;
    }
  }

  /** Pops one item from the legacy list queue (null on error or when empty). */
  async popLegacyQueueItem(): Promise<string | null> {
    try {
      return await this.client.lpop(LEGACY_PUSH_QUEUE_KEY);
    } catch {
      return null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.logger.log('Disconnecting Redis client...');
    await Promise.allSettled([this.client.quit()]);
  }
}
