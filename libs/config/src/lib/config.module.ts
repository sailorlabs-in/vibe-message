import * as path from 'path';
import { Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';

import adminAppConfig from './admin-app.config';
import appConfig from './app.config';
import authConfig from './auth.config';
import { parseEnvironment } from './config.schema';
import cryptoConfig from './crypto.config';
import databaseConfig from './database.config';
import mailConfig from './mail.config';
import pushConfig from './push.config';
import redisConfig from './redis.config';
import throttlerConfig from './throttler.config';
import vapidConfig from './vapid.config';

export const CONFIG_NAMESPACES = [
  appConfig,
  databaseConfig,
  redisConfig,
  authConfig,
  vapidConfig,
  mailConfig,
  adminAppConfig,
  cryptoConfig,
  throttlerConfig,
  pushConfig,
];

/**
 * Global configuration. Loads the root `.env` (whether the app runs from the
 * repo root or from `apps/<name>`), validates it with the zod schema and
 * exposes the namespaced configs through `ConfigService`.
 */
@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        path.resolve(process.cwd(), '.env'),
        path.resolve(process.cwd(), '../../.env'),
        path.resolve(__dirname, '../../.env'),
        path.resolve(__dirname, '../../../.env'),
        '.env',
      ],
      load: CONFIG_NAMESPACES,
      validate: (config: Record<string, unknown>) => parseEnvironment(config),
    }),
  ],
  exports: [NestConfigModule],
})
export class ConfigModule {}
