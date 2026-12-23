import { registerAs } from '@nestjs/config';

import { parseEnvironment } from './config.schema';

export default registerAs('auth', () => {
  const env = parseEnvironment();
  return {
    jwtSecret: env.JWT_SECRET,
    /** Seeded at gateway boot. */
    superAdmin: {
      email: env.SUPER_ADMIN_EMAIL,
      password: env.SUPER_ADMIN_PASSWORD,
      name: env.SUPER_ADMIN_NAME,
    },
  };
});
