import { assertSafeTestTargets, loadE2eEnv } from './load-env';
import { dropTestDatabase, flushTestRedis } from './test-infra';

/**
 * Drops the run's database unless E2E_KEEP_DB=true (handy when debugging).
 * run-e2e.js cleans up again after Jest exits, so an interrupted or crashed
 * run never leaves the database behind either.
 */
export default async function globalTeardown(): Promise<void> {
  loadE2eEnv();
  assertSafeTestTargets();
  if (process.env.E2E_KEEP_DB === 'true') {
    return;
  }
  await dropTestDatabase();
  await flushTestRedis();
}
