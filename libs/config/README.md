# @vibe-message/config

Global `ConfigModule` for every backend app (`type:infra`). It loads the root `.env`, validates it with the zod schema in `src/lib/config.schema.ts` and exposes namespaced configs:

`app`, `database`, `redis`, `auth`, `vapid`, `mail`, `adminApp`, `crypto`, `throttler`, `push` (exported as `appConfig`, `databaseConfig`, ...). Read them with `ConfigService.get('<ns>')` or `get('<ns>.<key>')`; never read `process.env` in feature code.

Adding a key: add it to the schema (with its default) and to the namespace that uses it, and document it in the root `.env.example`. Existing key names are used by k8s manifests and self-hosted installs: never rename them.
