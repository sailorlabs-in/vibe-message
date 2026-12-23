import { registerAs } from '@nestjs/config';

import { parseEnvironment } from './config.schema';

export default registerAs('redis', () => {
  const env = parseEnvironment();
  return {
    /** When set, takes precedence over host/port/credentials. */
    url: env.REDIS_URL,
    host: env.REDIS_HOST,
    port: env.REDIS_PORT,
    password: env.REDIS_PASSWORD,
    username: env.REDIS_USERNAME,
    db: env.REDIS_DB,
    tls: env.REDIS_TLS,
    keyPrefix: env.REDIS_KEY_PREFIX,
  };
});
