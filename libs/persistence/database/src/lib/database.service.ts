import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface DatabasePingResult {
  ok: boolean;
  latencyMs: number;
  error?: string;
}

@Injectable()
export class DatabaseService {
  private readonly logger = new Logger(DatabaseService.name);

  constructor(private readonly dataSource: DataSource) {}

  /** Runs `SELECT 1` and reports whether it worked and how long it took. */
  async ping(): Promise<DatabasePingResult> {
    const started = Date.now();
    try {
      await this.dataSource.query('SELECT 1');
      return { ok: true, latencyMs: Date.now() - started };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Database health check failed: ${message}`);
      return { ok: false, latencyMs: Date.now() - started, error: message };
    }
  }

  /** Shortcut for `ping()` that only returns the outcome. */
  async checkHealth(): Promise<boolean> {
    return (await this.ping()).ok;
  }

  /** The underlying TypeORM DataSource. */
  getDataSource(): DataSource {
    return this.dataSource;
  }
}
