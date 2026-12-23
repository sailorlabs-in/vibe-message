import { registerAs } from '@nestjs/config';

import { parseEnvironment } from './config.schema';

export default registerAs('vapid', () => {
  const env = parseEnvironment();
  return {
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
    subject: env.VAPID_SUBJECT || 'mailto:admin@example.com',
  };
});
