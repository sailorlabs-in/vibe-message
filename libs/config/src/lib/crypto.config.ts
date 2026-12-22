import { registerAs } from '@nestjs/config';

import { parseEnvironment } from './config.schema';

export default registerAs('crypto', () => {
  const env = parseEnvironment();
  return {
    /** Key used to encrypt notification payloads at rest. */
    systemKey: env.VIBE_SYSTEM_KEY,
  };
});
