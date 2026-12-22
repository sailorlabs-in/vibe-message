import { assertSafeTestTargets, loadE2eEnv, testDatabaseName } from './load-env';
import { buildTestSchema, flushTestRedis, recreateTestDatabase } from './test-infra';

/** Fresh database and Redis DB for every run. */
export default async function globalSetup(): Promise<void> {
  loadE2eEnv();
  assertSafeTestTargets();
  console.log(`\nCreating fresh test database "${testDatabaseName()}"...`);
  await recreateTestDatabase();
  console.log('Running migrations...');
  await buildTestSchema();
  await flushTestRedis();
  console.log('Running E2E tests...');
}
