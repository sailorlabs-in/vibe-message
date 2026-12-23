import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ConfigModule } from '@vibe-message/config';
import { DatabaseModule } from '@vibe-message/database';
import { LoggerModule } from '@vibe-message/logger';
import { RedisModule, RedisService } from '@vibe-message/redis';
import { WebPushModule } from '@vibe-message/web-push';

import { AppsModule } from './apps/apps.module';
import { AuthModule } from './auth/auth.module';
import { DevicesModule } from './devices/devices.module';
import { DripModule } from './drip/drip.module';
import { EmailModule } from './email/email.module';
import { HealthModule } from './health/health.module';
import { HttpCronModule } from './http-cron/http-cron.module';
import { PushModule } from './push/push.module';
import { QueuesModule } from './queues/queues.module';
import { RestModule } from './rest/rest.module';
import { SystemModule } from './system/system.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule,
    LoggerModule,
    DatabaseModule,
    RedisModule,
    WebPushModule,
    BullModule.forRootAsync({
      inject: [RedisService],
      useFactory: (redisService: RedisService) => ({
        connection: redisService.getBullMqConnectionOptions(),
      }),
    }),
    QueuesModule,
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [RedisService, ConfigService],
      useFactory: (redisService: RedisService, configService: ConfigService) => ({
        throttlers: [
          {
            ttl: (configService.get<number>('throttler.ttl') ?? 60) * 1000,
            limit: configService.get<number>('throttler.limit') ?? 100,
          },
        ],
        storage: new ThrottlerStorageRedisService(redisService.client),
      }),
    }),
    EmailModule,
    SystemModule,
    UsersModule,
    AuthModule,
    AppsModule,
    DevicesModule,
    PushModule,
    DripModule,
    HttpCronModule,
    HealthModule,
    RestModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
