import { registerAs } from '@nestjs/config';

import { parseEnvironment } from './config.schema';

export default registerAs('push', () => {
  const env = parseEnvironment();
  return {
    workerConcurrency: env.PUSH_WORKER_CONCURRENCY,
  };
});
