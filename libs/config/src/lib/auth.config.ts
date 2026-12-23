import { registerAs } from '@nestjs/config';

import { parseEnvironment } from './config.schema';

export type CookieSameSite = 'lax' | 'strict' | 'none';

export default registerAs('auth', () => {
  const env = parseEnvironment();
  if (env.COOKIE_SAME_SITE === 'none' && !env.COOKIE_SECURE) {
    // Browsers drop SameSite=None cookies that are not Secure.
    throw new Error('COOKIE_SAME_SITE=none requires COOKIE_SECURE=true');
  }
  return {
    jwtSecret: env.JWT_SECRET,
    /** Lifetime of the access token (cookie `vm_at`). */
    accessExpiration: env.JWT_ACCESS_EXPIRATION,
    refreshSecret: env.JWT_REFRESH_SECRET,
    /** Session length with "Keep me signed in". */
    refreshExpiration: env.JWT_REFRESH_EXPIRATION,
    /** Session length without it. */
    refreshExpirationShortTerm: env.JWT_REFRESH_EXPIRATION_SHORT_TERM,
    cookieSecret: env.COOKIE_SECRET,
    cookieSecure: env.COOKIE_SECURE,
    cookieSameSite: env.COOKIE_SAME_SITE as CookieSameSite,
    cookieDomain: env.COOKIE_DOMAIN,
    /** Seeded at gateway boot. */
    superAdmin: {
      email: env.SUPER_ADMIN_EMAIL,
      password: env.SUPER_ADMIN_PASSWORD,
      name: env.SUPER_ADMIN_NAME,
    },
  };
});
