import { registerAs } from '@nestjs/config';

import { parseEnvironment } from './config.schema';

export default registerAs('mail', () => {
  const env = parseEnvironment();
  return {
    /** Empty = use the SMTP settings stored in system_settings. */
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.SMTP_FROM,
    /** false only when SMTP_TLS_REJECT_UNAUTHORIZED=false (self-signed certs). */
    tlsRejectUnauthorized: env.SMTP_TLS_REJECT_UNAUTHORIZED,
  };
});
