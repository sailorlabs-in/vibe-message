import { registerAs } from '@nestjs/config';

import { parseEnvironment } from './config.schema';

export default registerAs('adminApp', () => {
  const env = parseEnvironment();
  return {
    appId: env.ADMIN_APP_ID,
    secretKey: env.ADMIN_SECRET_KEY,
    /** Undefined when unset: callers fall back to the VAPID public key. */
    publicKey: env.ADMIN_PUBLIC_KEY,
  };
});
