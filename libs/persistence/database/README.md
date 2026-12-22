# @vibe-message/database

TypeORM setup shared by the gateway and the worker (`type:infra`).

- `DatabaseModule`: `TypeOrmModule.forRootAsync` from the `database` config namespace (`DATABASE_URL`, `DB_SYNCHRONIZE`, `DB_LOGGING`), `migrationsRun: true`, migrations table `migrations`. Apps register repositories with `TypeOrmModule.forFeature([...])`.
- `DatabaseService`: `ping()` / `checkHealth()` for health endpoints.
- `dbOptions` / `createDataSourceOptions` / `databaseSettingsFromEnv`: DataSource options for the TypeORM CLI and tests.
- Entities (`src/lib/entities/`): `User`, `Warning`, `App`, `AppMember`, `DeviceToken`, `Notification`, `NotificationLog`, `SystemSettings`, `DripCampaign`, `DripStep`, `DripSentLog`, `CronJob`, `CronJobLog`. Table and column names are a contract with existing databases.

## Migrations

- `1767000000000-InitialSchema` is the baseline. On an empty database it creates the whole schema; when the `users` table already exists (databases built by the old `synchronize: true` server) it does nothing and is only recorded.
- New change: add `src/lib/migrations/<timestamp>-<PascalCaseName>.ts`, append the class to `migrations` in `src/lib/database.migrations.ts` (classes, not globs, so webpack bundles them) and export new entities through `database.entities.ts` and `index.ts`.
- Never edit a migration that has shipped. Keep `DB_SYNCHRONIZE=false` outside throwaway databases.
- `legacy-sql/` holds the hand-written SQL scripts used before migrations. Historical only.
