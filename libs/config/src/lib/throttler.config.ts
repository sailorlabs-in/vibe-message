import { registerAs } from '@nestjs/config';

import { parseEnvironment } from './config.schema';

export default registerAs('throttler', () => {
  const env = parseEnvironment();
  return {
    /** Window length in seconds. */
    ttl: env.THROTTLE_TTL,
    limit: env.THROTTLE_LIMIT,
  };
});
