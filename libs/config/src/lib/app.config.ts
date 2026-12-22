import { registerAs } from '@nestjs/config';

import { parseEnvironment } from './config.schema';

export default registerAs('app', () => {
  const env = parseEnvironment();
  return {
    nodeEnv: env.NODE_ENV,
    isProduction: env.NODE_ENV === 'production',
    isSelfHosted: env.IS_SELF_HOSTED,
    gatewayPort: env.GATEWAY_PORT ?? env.PORT ?? 3200,
    workerPort: env.WORKER_PORT,
    /** Canonical public URL of the frontend (reset-password links, etc.). */
    frontendUrl: env.FRONTEND_URL,
    allowedOrigins: env.ALLOWED_ORIGINS.split(',').map((origin) => origin.trim()),
    swaggerUser: env.SWAGGER_USER,
    swaggerPass: env.SWAGGER_PASS,
    enterpriseKey: env.ENTERPRISE_KEY,
    /** Licence server used to verify ENTERPRISE_KEY in self-hosted mode. */
    mainServerUrl: env.VIBE_MAIN_SERVER_URL,
    /** Base URL the vibe-message SDK uses for internal notifications. */
    notificationUrl: env.NOTIFICATION_URL,
  };
});
