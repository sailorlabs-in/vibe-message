import type { ConfigType } from '@nestjs/config';

import type adminAppConfig from './admin-app.config';
import type appConfig from './app.config';
import type authConfig from './auth.config';
import type cryptoConfig from './crypto.config';
import type databaseConfig from './database.config';
import type mailConfig from './mail.config';
import type pushConfig from './push.config';
import type redisConfig from './redis.config';
import type throttlerConfig from './throttler.config';
import type vapidConfig from './vapid.config';

export type AppConfig = ConfigType<typeof appConfig>;
export type DatabaseConfig = ConfigType<typeof databaseConfig>;
export type RedisConfig = ConfigType<typeof redisConfig>;
export type AuthConfig = ConfigType<typeof authConfig>;
export type VapidConfig = ConfigType<typeof vapidConfig>;
export type MailConfig = ConfigType<typeof mailConfig>;
export type AdminAppConfig = ConfigType<typeof adminAppConfig>;
export type CryptoConfig = ConfigType<typeof cryptoConfig>;
export type ThrottlerConfig = ConfigType<typeof throttlerConfig>;
export type PushConfig = ConfigType<typeof pushConfig>;
