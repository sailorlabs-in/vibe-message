# @vibe-message/redis

Global `RedisModule` and `RedisService` (ioredis) built from the `redis` config namespace (`REDIS_URL` or `REDIS_HOST`/`REDIS_PORT`, password, username, db, TLS, key prefix) (`type:infra`).

`RedisService` exposes `client`, `getBullMqConnectionOptions()` (used by `BullModule.forRootAsync`), `ping()` and the legacy push-list helpers `getLegacyQueueLength()` / `popLegacyQueueItem()` (`vibe:push_queue`, drained by the worker on boot).
