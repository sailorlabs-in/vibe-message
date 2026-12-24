import { Module } from '@nestjs/common';

import { AppsModule } from '../apps/apps.module';
import { AuthModule } from '../auth/auth.module';
import { CryptoModule } from '../crypto/crypto.module';
import { DevicesModule } from '../devices/devices.module';
import { DripModule } from '../drip/drip.module';
import { HttpCronModule } from '../http-cron/http-cron.module';
import { PushModule } from '../push/push.module';
import { SystemModule } from '../system/system.module';
import { UsersModule } from '../users/users.module';

import {
  AdminController,
  AppsController,
  AuthController,
  CronJobsController,
  CryptoController,
  PushController,
  SdkController,
  SdkInboxController,
  SystemController,
  UsersController,
} from './controllers';

/**
 * Hosts every HTTP controller of the gateway (except health). Domain modules
 * only expose services, so their dependency graph stays acyclic.
 */
@Module({
  imports: [
    AuthModule,
    CryptoModule,
    UsersModule,
    AppsModule,
    DevicesModule,
    PushModule,
    DripModule,
    SystemModule,
    HttpCronModule,
  ],
  controllers: [
    AuthController,
    UsersController,
    AppsController,
    PushController,
    SdkController,
    SdkInboxController,
    AdminController,
    SystemController,
    CronJobsController,
    CryptoController,
  ],
})
export class RestModule {}
