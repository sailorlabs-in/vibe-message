import { Global, Module } from '@nestjs/common';

import { WebPushService } from './web-push.service';

/** Requires the global `ConfigModule` and `RedisModule` to be imported by the app. */
@Global()
@Module({
  providers: [WebPushService],
  exports: [WebPushService],
})
export class WebPushModule {}
