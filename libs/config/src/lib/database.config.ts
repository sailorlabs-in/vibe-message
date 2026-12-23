import { registerAs } from '@nestjs/config';

import { parseEnvironment } from './config.schema';

export default registerAs('database', () => {
  const env = parseEnvironment();
  return {
    url: env.DATABASE_URL,
    synchronize: env.DB_SYNCHRONIZE,
    logging: env.DB_LOGGING,
  };
});
