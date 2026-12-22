import * as fs from 'fs';
import * as path from 'path';

import { parse } from 'dotenv';

const ROOT = path.resolve(__dirname, '../..');

/**
 * Loads the e2e environment into process.env: real env vars first, then the
 * local .env.test, then the committed .env.test.example. Runs before any app
 * module is imported (Jest setupFiles), because some of them read
 * process.env at import time (e.g. the payload crypto system key).
 *
 * `DB_NAME`, when set, replaces the database name of DATABASE_URL, so two
 * runs can use separate databases:
 *   DB_NAME=vibe-message-test-b REDIS_DB=14 npm run test:e2e:fast
 */
export function loadE2eEnv(): void {
  for (const file of ['.env.test', '.env.test.example']) {
    const fullPath = path.join(ROOT, file);
    if (!fs.existsSync(fullPath)) {
      continue;
    }
    const values = parse(fs.readFileSync(fullPath));
    for (const [key, value] of Object.entries(values)) {
      if (!Object.prototype.hasOwnProperty.call(process.env, key)) {
        process.env[key] = value;
      }
    }
  }
  if (process.env.DB_NAME && process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);
    if (decodeURIComponent(url.pathname.slice(1)) !== process.env.DB_NAME) {
      url.pathname = `/${encodeURIComponent(process.env.DB_NAME)}`;
      process.env.DATABASE_URL = url.toString();
    }
  }
}

/** Name of the database DATABASE_URL points at. */
export function testDatabaseName(): string {
  const raw = process.env.DATABASE_URL ?? '';
  try {
    return decodeURIComponent(new URL(raw).pathname.slice(1));
  } catch {
    return '';
  }
}

/** Guards the destructive setup steps against pointing at real data. */
export function assertSafeTestTargets(): void {
  const dbName = testDatabaseName();
  if (!/e2e|test/i.test(dbName)) {
    throw new Error(
      `Refusing to run e2e tests against database "${dbName}": its name (in DATABASE_URL) must contain "e2e" or "test".`
    );
  }
  if (process.env.REDIS_URL) {
    throw new Error(
      'REDIS_URL must be empty for e2e tests; set REDIS_HOST/REDIS_PORT/REDIS_DB instead.'
    );
  }
  const redisDb = Number(process.env.REDIS_DB ?? '0');
  if (!Number.isInteger(redisDb) || redisDb <= 0) {
    throw new Error('REDIS_DB must be a non-zero logical database for e2e tests (it is flushed).');
  }
}

loadE2eEnv();
