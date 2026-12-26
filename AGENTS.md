# AGENTS.md: Vibe Message

Guide for AI coding agents (Claude Code, Codex, Cursor, Copilot, Gemini and others) working in this repo. Read this before changing code. `README.md` has the product overview; this file covers what every feature does, how the code is put together and the rules for changing it.

## What this is

Vibe Message is an FCM-style **web push notification platform** (cloud at `vibemessage.sailorlabs.in`, also sold as a self-hosted enterprise build). Developers create an app in the dashboard, drop the `vibe-message` npm SDK into their site, register browsers as devices for their own user ids, and send pushes from their backend.

Features (all shipped):

- **Apps and credentials.** Each app gets a public app id (`app_…`), a public key (client SDK) and a secret key (`sk_…`, server SDK only). The owner can rotate the secret, deactivate (`is_active`) or delete the app. Apps are counted against the user's **app limit**.
- **VAPID web push.** One VAPID key pair per installation, served at `GET /sdk/vapid-public-key`. If no real keys are configured, a pair is generated once and shared through Redis so the gateway and worker always agree.
- **Device registration through the SDK.** The browser SDK subscribes through `PushManager`, then registers `{ externalUserId, subscription, timezone }` for the app. A device is a `device_tokens` row; `drip_anchor_date` is set when a new device is first registered (re-registering keeps the existing anchor date). Expired subscriptions (HTTP 410 or 404) are deactivated automatically.
- **External user targeting.** A push goes to every active device of the app, or only to the devices whose `external_user_id` is in `targets.externalUserIds`. Silent (data-only) pushes are supported.
- **Scheduled notifications.** `scheduledAt` stores an absolute time; pushes due within 24 hours become delayed BullMQ jobs, later ones are picked up by the per-minute scheduler. Upcoming pushes are listed in the app's "Scheduled" tab.
- **Drip campaigns.** One campaign per app with ordered steps (`delay_days`, a local send time, a payload). The per-minute scheduler sends each step to each device when the device's own **timezone** reaches the step time and `drip_anchor_date + delay_days` has passed; `drip_sent_logs` prevents duplicates.
- **Notification history and delivery logs.** Every push is a `notifications` row with one `notification_logs` row per device (`PENDING → SENT/FAILED → DELIVERED`, or `SKIPPED` for muted or frequency-capped devices). The service worker reports delivery to `POST /sdk/track` using the `notificationLogId` injected into each payload. The dashboard shows history, per-device logs, a payload preview, and lets owners delete one or all notifications.
- **Payload encryption.** In transit, SDK requests carry an AES (crypto-js) ciphertext instead of plain JSON: encrypted with the app's public key for device calls and with the secret key for server pushes. At rest, `notifications.payload_json` is AES-encrypted with the system key (`VIBE_SYSTEM_KEY`); the gateway encrypts any legacy plain-text rows at boot.
- **App members and roles.** The owner can share an app by email as `moderator` (can edit the app and send pushes) or `viewer` (read only). Only the owner can rotate the secret, delete the app or manage members. Shared users get an email.
- **Super-admin console.** New sign-ups start `PENDING` and need approval. Super admins approve or ban users, promote to super admin, send warnings (stored, emailed and pushed), set per-user app and cron-job limits, grant the retention permission, delete users, wipe every device system-wide and issue or revoke enterprise license keys. Approval, ban, warning and limit changes trigger an email and an in-dashboard push.
- **HTTP cron jobs.** Users schedule HTTP calls (`GET/POST/PUT/PATCH/DELETE`, headers, body, cron expression with timezone, 5–120 s timeout, 0–3 retries), run them on demand, pause them and read per-run logs (status code, duration, headers, body truncated to 2 KB). Counted against the user's **cron-job limit**. A failed run sends the owner a failure-alert push when `notify_on_failure` is on.
- **Retention cleanup.** Every night at 00:00 the worker deletes notifications older than the app's `retention_days`, falling back to the global `default_retention_days` (14). Users need `can_manage_retention` to change an app's retention.
- **System settings** (super admin, `system_settings` row id 1): default retention, SMTP settings (used only when `SMTP_HOST` is not set in the environment) and toggles that hide forgot-password and email verification. `GET /system/public-settings` returns these flags AES-encrypted for the login and sign-up screens; both features are hidden automatically when no SMTP is configured.
- **Email.** Styled like the dashboard (cobalt on cloud, teal on self-hosted installs, links to the install's own `FRONTEND_URL`). Verification on sign-up (24 h token in Redis), password reset (token in Redis), and account approved / banned / warning / app-limit / app-shared emails, rendered from EJS templates by the worker.
- **Internal admin notifications.** A built-in app named `Admin Panel Notifications` (credentials from `ADMIN_APP_ID` / `ADMIN_SECRET_KEY` / `ADMIN_PUBLIC_KEY`) is created at boot. The dashboard fetches its public credentials from `GET /apps/system/public` and registers each signed-in user's browser on it (external user id = email), so the platform can push to its own users. The same response carries `user_hash`, the signed-in user's inbox hash, for the inbox bell in the app shell. The dashboard also uses the SDK's soft ask, foreground toasts, pause control and iOS install guide (`public/manifest.json` makes the install possible). Alerts carry a `click_action`, their own `tag` and `collapseKey`, and `urgency: 'high'` for bans, warnings and cron failures; cron failures link to `/cron-jobs?logs=<id>`. It cannot be edited, rotated or deleted.
- **Self-hosted enterprise mode** (`IS_SELF_HOSTED=true`). The gateway verifies `ENTERPRISE_KEY` against the cloud's `GET /user/verify-license` at boot and exits on failure. Sign-ups are auto-approved with no limits and no email verification, licensing endpoints return 403 and are hidden from Swagger, CORS is open, and the gateway serves the built frontend.
- **Swagger** at `/docs`, behind basic auth (`SWAGGER_USER` / `SWAGGER_PASS`). **Health** at `GET /health` (database, Redis, push queue counts, active cron schedulers, process info).
- **Landing, docs, license and terms pages** in the frontend.

SDK 1.2 ("FCM parity", all shipped):

- **Topics.** Devices subscribe to named topics (`device_topics` rows, `DeviceTopic` entity; `SdkLimits.TOPIC_PATTERN`, max 100 per device) through `POST /sdk/topics`. The dashboard lists them with device counts (`GET /apps/:id/topics`).
- **Device properties.** `device_tokens.properties` (jsonb, max 50 keys; string, number or boolean) set through `POST /sdk/properties` (merge, `null` deletes, or `replace`).
- **Targeting.** `targets.externalUserIds`, `targets.topics` and `targets.properties` AND together (inside each, any value matches; an array property value means any of). Stored on the notification as `target_topics` / `target_properties`.
- **Mute.** `device_tokens.muted_until` set through `POST /sdk/mute` (max 30 days). Muted devices get a `SKIPPED` log with `error_message = 'DEVICE_MUTED'`.
- **Subscription refresh.** The service worker's `pushsubscriptionchange` handler and the client's `syncSubscription()` call `POST /sdk/refresh-subscription`, which moves every active device row of the old endpoint to the new subscription (user, topics and properties stay).
- **Click and dismiss tracking.** The service worker posts `CLICKED` (with the action id) and `DISMISSED` to `POST /sdk/track-event`; logs keep `clicked_at`, `clicked_action`, `dismissed_at` and `read_at`. A click also promotes a `PENDING`/`SENT` log to `DELIVERED`.
- **Rich notifications.** Payloads may carry `actions` (max 2, per-action `url`), `badge`, `tag`, `renotify`, `requireInteraction`, `vibrate`, `timestamp`, `lang`, `dir`.
- **Delivery options.** `options: { ttl, urgency, collapseKey }` (stored in `notifications.options_json`) map to the web-push `TTL`, `Urgency` and `Topic` headers.
- **Quiet hours and frequency cap.** Per app (`apps.quiet_hours_start/end` as `HH:MM`, may wrap midnight; `apps.frequency_cap_per_day` 1–100), edited in the dashboard. The worker holds pushes that fall in a device's local quiet hours and re-enqueues them (`deferred: true`) for the end; pushes over the daily cap get a `SKIPPED` log with `FREQUENCY_CAPPED`. `urgency: 'high'` bypasses both.
- **Idempotency.** `idempotencyKey` on `/push/send` (and per batch message): the first success `data` is kept in Redis for 24 h (`SdkRedisKeys.idempotency`) and replayed for the same key.
- **Batch, status and cancel.** `POST /push/batch` (≤ 100 messages, one result each), `POST /push/status` (status, stats, optional logs) and `POST /push/cancel` (scheduled and not yet dispatched only; sets `notifications.cancelled_at`). The dashboard shows per-notification stats and can cancel scheduled pushes (`POST /apps/:id/notifications/:notificationId/cancel`).
- **In-app inbox.** `POST /sdk/inbox` and `POST /sdk/inbox/read` list and mark a user's notifications. They need a `userHash` = hex HMAC-SHA256(externalUserId, app secret key) made on the customer's server (`createUserHash`).
- **SDK UI widgets** (`libs/sdk/src/ui`, plain DOM, `vm-` classes): soft-ask prompt, preference center (topics + pause), inbox bell, foreground toasts, iOS install state and "Add to Home Screen" guide.
- **React subpath** `vibe-message/react`: `VibeProvider`, `useVibe`, `usePushPermission`, `usePushSubscription`, `useTopics`, `<VibeInbox>`, `<VibePreferenceCenter>`, `<VibeSoftAsk>`. React is an optional peer dependency; the root import never loads it.
- **CLI** (`npx vibe-message`): `init [--dir] [--force]`, `test --user <id>` (sends one push; `VIBE_APP_ID`, `VIBE_SECRET_KEY`, `VIBE_BASE_URL`), `doctor` (service-worker version, gateway reachability, HTTPS hint), `--help`, `--version`. The service worker template lives in `libs/sdk/bin/sw-template.js` and starts with `// vibe-message-sw v<version>`.

Planned, not shipped: the rest of the roadmaps in `ai_implementation_plans/` (intelligent delivery, advanced segmentation beyond topics and properties, omnichannel delivery, conversion analytics, webhooks). Do not document or assume them as existing behaviour.

It is an **Nx monorepo** using **npm workspaces** with one root lockfile:

| Project                           | Path                     | Stack                                                              | Port                                                                 |
| --------------------------------- | ------------------------ | ------------------------------------------------------------------ | -------------------------------------------------------------------- |
| `@vibe-message/gateway`           | `apps/gateway`           | NestJS 11, TypeORM, BullMQ producer, Swagger                       | `GATEWAY_PORT` → `PORT` → 3201 (`/api`, Swagger at `/docs`)          |
| `@vibe-message/worker-service`    | `apps/worker-service`    | NestJS 11, BullMQ consumers, web-push, Nodemailer + EJS            | `WORKER_PORT` → 3203 in dev, 3201 in containers (`GET /health` only) |
| `@vibe-message/frontend`          | `apps/frontend`          | Vite 5, React 18, Redux Toolkit, React Router 6, Tailwind 3, Axios | 3200                                                                 |
| `@vibe-message/notification-demo` | `apps/notification-demo` | Next.js 16, React 19, Tailwind 4, `vibe-message` SDK               | 3202                                                                 |
| `vibe-message`                    | `libs/sdk`               | TypeScript, rollup; **published to npm**                           | —                                                                    |

Infrastructure: PostgreSQL (all data), Redis (BullMQ, rate limiting, app cache, auth tokens, shared VAPID keys).

## Commands

Run from the repo root.

```bash
npm install                                   # also links the @vibe-message/* workspace packages
npm run serve-all                             # dev: every app in watch mode (tools/dev/serve-all.js: clears leftovers first, stops the whole tree on Ctrl+C)
npm run dev:clean                             # stop leftover dev processes and free ports 3200-3203
npm run serve:self                            # same, with IS_SELF_HOSTED=true
npm run serve:gateway                         # one app: also serve:worker-service, serve:frontend, serve:notification-demo
npx nx build @vibe-message/gateway            # builds its libs first (^build)
npm run build-all                             # every project (build-all:prod for production configuration)
npm run build:sdk                             # nx build vibe-message
npm run preview-all                           # run the built gateway + worker (node apps/*/dist/main.js)
npm run lint:all                              # eslint on all sources (lint:<project> for one)
npx nx run-many -t lint                       # per-project lint, including package.json dependency checks
npx nx sync                                   # fix TS project references after changing lib imports
npm run test:e2e                              # e2e suites on a fresh test database, with coverage
npm run test:e2e:fast -- apps/gateway/test/auth   # one folder, no coverage
npm test                                      # unit specs of every project (npx nx test <project> for one)
```

Local dev needs the gateway **and** the worker: without the worker nothing is delivered, no email is sent and no cron runs.

`.env` lives at the repo root (copy `.env.example`). Every key is validated by the zod schema in `libs/config/src/lib/config.schema.ts` and exposed as namespaced configs (`app`, `database`, `redis`, `auth`, `vapid`, `mail`, `adminApp`, `crypto`, `throttler`, `push`). Add new keys to the schema **and** to `.env.example`. Never rename an existing key: k8s manifests and self-hosted installs depend on them.

## Repository layout

```
apps/
  gateway/src/
    main.ts                bootstrap: license check (self-hosted), /api prefix rule, CORS, ValidationPipe,
                           ResponseInterceptor, GlobalExceptionFilter, Swagger, frontend static serving, boot seeding
    app/
      app.module.ts
      common/exceptions/   custom-exception.factory.ts (CustomExceptionFactory.create(ErrorCodes.X))
      common/utils/        cors.util.ts (public CORS paths + ALLOWED_ORIGINS), validation and internal-error helpers
      queues/              QueuesModule: global BullMQ connection + queue registration (producer side)
      auth/                services/ (auth), guards/ (auth, approved, roles), decorators/ (roles), constants/, types/
      users/               services/ (users, warnings, enterprise licence keys, super-admin seed)
      apps/                services/ (apps, members, credentials, Redis app cache)
      devices/             services/ (device registration)
      push/                services/ (create notification + enqueue, history, logs, payload preview, encryption backfill)
      drip/                services/ (drip campaigns)
      http-cron/           services/ (cron-job CRUD, scheduler sync with the worker queue)
      email/               services/email.service.ts (enqueues send-mail jobs)
      system/              services/ (system settings, internal notification app)
      health/              GET /health (own module)
      rest/                RestModule: controllers/ (every HTTP controller) and dtos/{request,response}/
  worker-service/src/
    main.ts
    assets/templates/      EJS email templates on shared partials/ (layout, button, callout, link fallback);
                           colours come from app/email/constants/mail-theme.constants.ts (cloud cobalt or
                           self-hosted teal, chosen by IS_SELF_HOSTED) and links from FRONTEND_URL
    app/
      queues/              WorkerQueuesModule: global BullMQ connection + every queue (shared job options)
      push/                push processor, delivery service, legacy Redis list drain
      scheduler/           scheduler-cron processor: nightly cleanup + per-minute scheduled/drip dispatch
      http-cron/           http-cron processor, syncs enabled jobs' schedulers on boot
      email/               mail processor + mailer service (SMTP from env, else system_settings)
      notifications/       internal-notification sender (cron failure alerts)
      health/              GET /health
  frontend/src/            features/<domain>/, components/ (ui kit, layout, system), store/ (RTK Query api + auth slice), lib/ (gsap), utils/, context/, constants/, styles/
  notification-demo/       Next.js demo: app/, lib/, public/push-sw.js
libs/                      each one is an npm workspace package
  sdk/                     vibe-message (npm): client + server SDK, `npx vibe-message init` CLI
  common/                  @vibe-message/common: GlobalExceptionFilter, CustomException, ResponseInterceptor,
                           RequestIdMiddleware, payload crypto utils
  config/                  @vibe-message/config: ConfigModule (global), zod env schema, namespaced configs
  logger/                  @vibe-message/logger: pino LoggerModule
  shared-constants/        @vibe-message/shared-constants: ErrorCodes catalog, enums, shared types (no Nest deps)
  modules/queues/          @vibe-message/queues: queue names, job names, payload types, default job options
  modules/redis/           @vibe-message/redis: global RedisModule / RedisService
  modules/web-push/        @vibe-message/web-push: WebPushModule / WebPushService (shared VAPID keys)
  persistence/database/    @vibe-message/database: DatabaseModule, entities/, migrations/
k8s/                       cloud manifests (KIND); deploy-vibe.sh / update-component.sh drive them
selfhosted/                docker-compose for the self-hosted image
postman/                   Postman collection of every gateway route + local/cloud environments; update it when a route changes
ai_implementation_plans/   roadmap notes (not implemented)
```

## Backend architecture rules

**Module layering in the gateway (keep it acyclic).**

- Domain modules (`auth`, `users`, `apps`, `devices`, `push`, `drip`, `system`, `http-cron`, `email`, `admin`) hold **services only**. They export services and never declare controllers.
- Every HTTP controller lives in `app/rest/controllers/` and is registered in `RestModule`. Request and response DTOs go in `app/rest/dtos/{request,response}/`. `health` is the one exception and keeps its own module.
- The gateway **never** delivers pushes, sends mail or runs crons. It writes the row and enqueues a job; the worker does the work.
- Dependency direction: lower-level domains (`users`, `email`, `system`) are imported by higher ones (`auth`, `apps`, `push`, `http-cron`), and `rest` imports everything. **Do not add `forwardRef()`.** If you think you need one, move the code to the right layer.

**Worker.** One feature module per queue (`push`, `scheduler`, `http-cron`, `email`), plus `notifications` and `health`. Processors only orchestrate; logic lives in services. The worker finds the internal app but never creates it (the gateway seeds it).

**Feature folder shape** (both apps): `<feature>/<feature>.module.ts` plus `services/`, `guards/`, `decorators/`, `processors/`, `utils/`, `types/`, `constants/` as needed. Use kebab-case file names with a role suffix (`*.service.ts`, `*.controller.ts`, `*.guard.ts`, `*.processor.ts`, `*.dto.ts`, `*.entity.ts`, `*.util.ts`, `*.constants.ts`, `*.types.ts`).

**Shared libs.** Import libs only by package name (`@vibe-message/database`), never by a relative `libs/...` path. A new lib needs `package.json` (with `main` pointing at `dist`), `project.json` with a `type:*` tag, `tsconfig.json` and `tsconfig.lib.json`, `eslint.config.mjs`, `src/index.ts`, and an entry in the root `tsconfig.json` references. Then run `npm install` and `npx nx sync`.

Module-boundary tags are enforced by `@nx/enforce-module-boundaries` in `eslint.config.mjs`:

| Tag             | Projects                                             | May import                      |
| --------------- | ---------------------------------------------------- | ------------------------------- |
| `type:app`      | gateway, worker-service, frontend, notification-demo | infra, common, contract, shared |
| `type:infra`    | config, logger, queues, redis, web-push, database    | common, contract                |
| `type:common`   | common                                               | contract                        |
| `type:shared`   | sdk (`vibe-message`)                                 | contract                        |
| `type:contract` | shared-constants                                     | nothing                         |

**Dependency injection and types.** These projects use `emitDecoratorMetadata`. Do **not** turn constructor-injected classes into `import type`, because Nest would lose the DI token at runtime. Use `import type` only for pure types.

## Data and migrations

- Entities live in `libs/persistence/database/src/lib/entities/` and must be exported from the lib's `index.ts`: `User`, `Warning`, `App`, `AppMember`, `DeviceToken`, `Notification`, `NotificationLog`, `SystemSettings`, `DripCampaign`, `DripStep`, `DripSentLog`, `CronJob`, `CronJobLog`, `DeviceTopic`. Columns are snake_case and named explicitly in `@Column({ name })`. Table and column names are a contract with existing databases: never rename them.
- `migrationsRun: true`: migrations run automatically when the gateway or worker boots. The first one is the baseline `1767000000000-InitialSchema`, which creates the whole schema on an empty database and **skips itself when the tables already exist** (databases created by the old `synchronize: true` server).
- Add a new file in `migrations/` named `<timestamp>-<PascalCaseName>.ts` **and** append its class to the `migrations` array in `database.migrations.ts` (entities and migrations are listed as classes, not globs, so they survive webpack bundling). New entities go into `database.entities.ts` the same way. Never edit a migration that has already shipped.
- `DB_SYNCHRONIZE` defaults to `false` and must stay `false` outside throwaway local databases. The SQL scripts in `libs/persistence/database/legacy-sql/` are historical; do not add new ones.
- `DatabaseService.ping()` is the shared DB health check.
- Register repositories with `TypeOrmModule.forFeature([...])` in the module whose providers inject them.

## Auth and authorization

- **Dashboard auth is a cookie session** (same model as the Relayflow chat-app). `POST /auth/signup` and `POST /auth/login` return `{ success, data: { user } }` and set two signed (HMAC, `COOKIE_SECRET`) httpOnly cookies: `vm_at`, the access JWT (`JWT_SECRET`, `JWT_ACCESS_EXPIRATION` 15m, path `/`, claims `{ userId, email, role, status, sid, tokenType }`), and `vm_rt`, the refresh JWT (`JWT_REFRESH_SECRET`, path `/api/auth`). Tokens never appear in bodies or `localStorage`; Bearer headers are ignored. Code: `app/auth/services/auth-cookie.service.ts`, `auth-session.service.ts`.
- **Sessions live in Redis** (`auth:session:<sid>`, `auth:user-sessions:<userId>`); the guard rejects an access token whose session is gone. `POST /auth/refresh` rotates the refresh token (single use; a reused one ends the session, with a 10 s grace for parallel tabs) and reloads `role`/`status` from the database, so approvals apply within one access-token lifetime. `POST /auth/logout` ends the session. Login's `keepMeSignedIn` picks `JWT_REFRESH_EXPIRATION` (7d, persistent cookies) or `JWT_REFRESH_EXPIRATION_SHORT_TERM` (12h, browser-session cookies). Changing the password ends the user's other sessions; resetting it, deleting the account, a ban or an admin delete end all of them.
- **Passwords travel RSA-encrypted.** Every password field of `/auth/login`, `/auth/signup`, `/auth/change-password` and `/auth/reset-password` is base64 RSA-OAEP (SHA-256) ciphertext made with the key from `GET /crypto/public-key` (`app/crypto`, `RSA_PRIVATE_KEY`; unset = a pair generated once and shared through Redis, like VAPID). Login treats unreadable ciphertext as `auth.invalid-credentials`; the other routes answer `auth.unreadable-password`, and `auth.weak-password` under 6 characters. `POST /crypto/encrypt` (non-production only) encrypts for Swagger. Passwords are hashed with bcrypt.
- Cookies are `Secure` per `COOKIE_SECURE` (default: cloud production only), `SameSite` per `COOKIE_SAME_SITE` (default `lax`). CORS sends `Access-Control-Allow-Credentials` only for `ALLOWED_ORIGINS`/`FRONTEND_URL` (any origin in development).
- **Roles**: `SUPER_ADMIN`, `ADMIN` (every normal user). **Statuses**: `PENDING`, `APPROVED`, `BANNED`. Cloud sign-ups start `PENDING` with `app_limit=5` and `cron_job_limit=10`; self-hosted sign-ups start `APPROVED` with no limits. The super admin is seeded at boot from `SUPER_ADMIN_*` if none exists.
- **Guards** (`app/auth/guards`): `JwtAuthGuard` verifies the `vm_at` cookie and its Redis session and sets `req.user`; `ApprovedGuard` rejects users who are not `APPROVED` (super admins pass); `RolesGuard` + `@Roles('SUPER_ADMIN')` protects `/admin/*` and `PUT /system/settings`. App, cron-job and most account routes use `JwtAuthGuard` + `ApprovedGuard`.
- **App-member roles** are checked in the apps service: `owner` (the app's `user_id`, or an `app_members` row), `moderator`, `viewer`; super admins act as `superadmin` on every app. Viewers cannot edit or push; only the owner rotates, deletes or manages members; changing `retention_days` needs `can_manage_retention`.
- **Email verification and password reset** use random 32-byte tokens stored in Redis (`email_verify:<token>`, 24 h; `pwd_reset:<token>`) and links built from `FRONTEND_URL`.
- **SDK auth** (no JWT):
  - Device calls (`/sdk/register-device`, `/sdk/unregister-device`) send `{ appId, payload }`, where `payload` is the AES ciphertext of `{ publicKey, externalUserId, subscription, timezone }` (or `{ externalUserId, endpoint? }`) encrypted with the app's **public key**. The gateway looks the app up by public id (Redis-cached for 1 h), decrypts, then checks the public key and that the app is active.
  - Server pushes (`/push/send`) send `{ appId, payload }` with the notification, targets and `scheduledAt` encrypted with the app's **secret key**. Decryption with the secret key is the authentication.
  - Device-scoped calls (`/sdk/topics`, `/sdk/properties`, `/sdk/mute`) use the same encrypted `{ appId, payload }` body as register-device (payload carries `publicKey` and `externalUserId`, optional `endpoint` to target one device).
  - `/sdk/refresh-subscription` is **plain JSON** (the service worker has no crypto); the old endpoint acts as the capability.
  - The inbox routes (`/sdk/inbox`, `/sdk/inbox/read`) use the public-key body **plus** a `userHash` (hex HMAC-SHA256 of the external user id keyed with the secret key), compared with `timingSafeEqual`; a wrong hash is `inbox.invalid-user-hash` (401).
  - `/push/batch`, `/push/status` and `/push/cancel` are encrypted with the **secret key** like `/push/send`.
  - `/sdk/track`, `/sdk/track-event` and `/sdk/vapid-public-key` are unauthenticated (plain JSON).
- **Rate limiting**: a global `ThrottlerGuard` (Redis storage, `THROTTLE_TTL` s / `THROTTLE_LIMIT` requests, default 100 per minute). `/health` skips it.
- **CORS**: open for `/health`, `/sdk/*`, `/push/*`, `/user/verify-license`, in development and in self-hosted mode; otherwise limited to `ALLOWED_ORIGINS`.
- Swagger (`/docs`) uses basic auth with `SWAGGER_USER` / `SWAGGER_PASS`.

## Public API contract

The published SDK (`libs/sdk`), its generated service worker (`npx vibe-message init`), the notification demo and every customer integration call these routes. **Never change their path, method, request shape or success body**; add new versions instead.

- `GET /sdk/vapid-public-key` → `{ success: true, data: { publicKey } }`
- `POST /sdk/register-device` `{ appId, payload }` → 201 `{ success: true, data: { deviceId, message } }`
- `POST /sdk/unregister-device` `{ appId, payload }` → `{ success: true, message }`
- `POST /sdk/track` `{ logId, status: 'DELIVERED'|'FAILED', errorMessage? }` → `{ success: true, message }`
- `POST /push/send` `{ appId, payload }` → `{ success: true, data: { notificationId, sent, failed, message } }`
- `GET /health`
- `GET /user/verify-license?licenseKey=` → `{ success: true, data: { valid, ownerName?, ownerEmail? } }` (called by every self-hosted install at boot)

Added in SDK 1.2 (same rules apply; `/push/send` also gained optional `notification` rich fields, `targets.topics`, `targets.properties`, `options: { ttl, urgency, collapseKey }` and `idempotencyKey` with an unchanged success body):

- `POST /sdk/refresh-subscription` plain JSON `{ appId, oldEndpoint, subscription, timezone? }` → `{ success: true, data: { updated } }` (404 `DEVICE_NOT_FOUND` when no row matches)
- `POST /sdk/topics` `{ appId, payload }` (public key; `{ publicKey, externalUserId, endpoint?, subscribe?, unsubscribe? }`) → `{ success: true, data: { topics } }`
- `POST /sdk/properties` `{ appId, payload }` (public key; `{ publicKey, externalUserId, endpoint?, properties, replace? }`) → `{ success: true, data: { properties } }`
- `POST /sdk/mute` `{ appId, payload }` (public key; `{ publicKey, externalUserId, endpoint?, until: ISO | null }`) → `{ success: true, data: { mutedUntil } }`
- `POST /sdk/track-event` plain JSON `{ logId, event: 'CLICKED'|'DISMISSED', action? }` → `{ success: true, message: 'Event tracked' }`
- `POST /sdk/inbox` `{ appId, payload }` (public key; `{ publicKey, externalUserId, userHash, limit?, before? }`) → `{ success: true, data: { items, unreadCount } }`
- `POST /sdk/inbox/read` `{ appId, payload }` (public key; `{ publicKey, externalUserId, userHash, notificationIds? }`) → `{ success: true, data: { unreadCount } }`
- `POST /push/batch` `{ appId, payload }` (secret key; `{ messages: [...] }`, ≤ 100 else `push.batch-too-large`) → `{ success: true, data: { results: [{ index, success, notificationId?, errorCode?, message? }] } }`
- `POST /push/status` `{ appId, payload }` (secret key; `{ notificationId, includeLogs? }`) → `{ success: true, data: { notificationId, status, scheduledAt, dispatchedAt, cancelledAt, stats, logs? } }`
- `POST /push/cancel` `{ appId, payload }` (secret key; `{ notificationId }`) → `{ success: true, data: { notificationId, cancelled: true } }` (409 `notification.not-cancellable` otherwise)

Errors on these routes keep `success: false` and `message`; clients may also read `errorCode`.

**Route prefix rule.** The gateway uses the global prefix `/api` everywhere **except cloud production** (`NODE_ENV=production` and not self-hosted), where the k8s ingress strips `/api` before forwarding. Clients always call `https://<host>/api/...` (the SDK default base URL is `https://vibemessage.sailorlabs.in/api`). Do not hard-code the prefix in controllers.

## Background jobs

Queues (`@vibe-message/queues`, Redis names are a contract with running deployments):

| Constant                    | Redis name          | Jobs                                                                                         | Producer                                   |
| --------------------------- | ------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `QueueNames.PUSH`           | `push-notification` | `deliver-push` `{ notificationId, appId, targetUserIds?, fromScheduler?, targetDeviceIds? }` | gateway (send, schedule), worker scheduler |
| `QueueNames.SCHEDULER_CRON` | `scheduler-cron`    | `midnight-cleanup`, `timezone-drip-scheduler` (repeatable)                                   | worker on boot                             |
| `QueueNames.MAIL`           | `mail-queue`        | `send-mail` `{ to, template, data }`                                                         | gateway email service                      |
| `QueueNames.HTTP_CRON`      | `http-cron-queue`   | `execute-http-cron` `{ cronJobId, isManual? }`                                               | gateway (CRUD, run now), worker on boot    |

- The gateway only **produces** jobs. All consumers and repeatable registrations live in `worker-service`. Repeatable scheduler ids: `system-midnight-cleanup` (`0 0 * * *`), `system-timezone-scheduler` (`* * * * *`), `http-cron-<id>` (the job's own cron and timezone).
- Push delivery concurrency comes from `PUSH_WORKER_CONCURRENCY` (default 5). On boot the push worker drains the legacy Redis list `vibe:push_queue` into BullMQ.
- To add a job: add or reuse a queue and job name and its payload type in `libs/modules/queues`, enqueue from a gateway service, and handle `job.name` in the matching worker processor.
- **Careful:** `scheduler-cron` runs **as soon as a worker starts**. `midnight-cleanup` **deletes notifications** (and their logs) older than each app's retention, and `timezone-drip-scheduler` sends due scheduled pushes and drip steps to real devices every minute. Starting the worker against a database you care about **deletes data and sends notifications**. HTTP cron jobs also start firing real HTTP requests.

## Frontend notes (frontend)

```
src/
  App.tsx              routes only (public, protected, super-admin)
  features/<domain>/   components/, hooks/, utils/, types.ts as needed
    landing/           landing page
    docs/              developer documentation page
    legal/             license and terms of service
    auth/              login, sign-up, forgot/reset password, verify email, ProtectedRoute
    dashboard/         dashboard overview
    apps/              app list, AppDetails tabs (overview, members, subscribers, push composer, drip, history, scheduled)
    cron-jobs/         HTTP cron jobs, editor and logs modals, cron helpers
    profile/           account, security, notifications, enterprise key, system settings (super admin), danger zone
    admin/             pending-approval screen, super-admin user management
    notifications/     NotificationContext (one SDK client, registers the browser on the internal app), DashboardVibe
                       (`vibe-message/react` provider for widgets), NotificationBell, NotificationPrompt
  components/          ui/ (the Dispatch kit: buttons, fields, tables, modals, CodeBlock + highlighter,
                       DispatchLoader, RouteTransition), layout/ (marketing, auth, app shells, logo), system/
  context/             auth, system (public settings), theme
  store/               Redux Toolkit store: api/ (RTK Query, one file per domain) and slices/authSlice (session only)
  lib/gsap.ts          GSAP + plugin registration, shared durations/eases, reduced-motion helper
  utils/               api.ts (axios instance used by RTK Query and the auth thunks), cn, crypto, icons
  constants/, types/, styles/
```

- Keep `App.tsx` route-only. Put screen logic in `features/`. A component used by one feature lives there and moves to `components/` once a second feature needs it.
- Imports: use `./x` inside the same folder and `@/...` (maps to `src/`) for everything else. Do not write `../../` chains.
- API base URL: `VITE_API_URL` (absolute URL or `/api`). In dev mode the browser calls `<VITE_BACKEND_URL>/api` directly (default `http://localhost:3201`; the gateway allows every origin in development), unless `VITE_API_URL` is absolute. Production builds use `/api` on their own origin. `VITE_ADMIN_APP_ID` / `VITE_ADMIN_PUBLIC_KEY` identify the internal notifications app.
- **Design:** `apps/frontend/DESIGN.md` is the contract (tokens, type, kit, motion). Read it before building UI; use the kit in `components/ui` and the tokens, never raw hex or the removed `theme-*` classes.
- **Data:** every server call outside sign-in goes through RTK Query (`src/store/api/`, see its README). Add endpoints with `injectEndpoints` in the domain file, give them cache tags, and use the generated hooks in components. Default cache is 60 s (`CACHE_TIME`); the cache is reset on login, sign-up and logout. Only `loginUser`, `signupUser` and `getCurrentUser` stay as thunks in `authSlice`. Do not add new slices for server data.
- Read errors with `getApiErrorMessage(error)` for display and branch on `getApiErrorCode(error)` (the server's `errorCode`), never on message text.
- **Motion:** GSAP through `@/lib/gsap` and `useGSAP` with a `scope`; transforms and opacity only, a reduced-motion fallback, and no horizontal overflow at any width.
- The frontend uses the `vibe-message` workspace package; it no longer vendors a copy of the SDK.
- Verify with `npx nx build @vibe-message/frontend` and lint.

## SDK notes (`libs/sdk`)

- Published to npm as **`vibe-message`**. Never rename the package, its exports (`initNotificationClient`, `initServerClient`, the client and server classes) or the `vibe-message` CLI binary.
- Any change to the public API or to the payload it sends needs a version bump in `libs/sdk/package.json` (semver) and an update to `libs/sdk/README.md`, which is the npm page.
- The SDK must keep working against both the cloud and self-hosted gateways, and older published SDK versions must keep working against a new gateway (see Public API contract).
- Build: `npx nx build vibe-message` (rollup, outputs `dist/index.js`, `dist/index.esm.js`, the `vibe-message/react` subpath and types).
- Layout: `src/client.ts` (browser), `src/serverClient.ts` (server), `src/ui/` (widgets, SSR-safe, no window access at import), `src/react/` (React subpath; never imported from `src/index.ts`), `bin/vibe-message.js` (CLI), `bin/sw-template.js` (service worker). After changing the template, copy it to `apps/frontend/public/push-sw.js` and `apps/notification-demo/public/push-sw.js`, and to `apps/frontend/src/features/docs/swTemplate.ts`.

## Tests

- **E2E** suites live in `apps/gateway/test/<domain>/*.e2e-spec.ts` (`admin`, `apps`, `auth`, `cron-jobs`, `health`, `push`, `sdk`, `system`, `users`; helpers in `test/utils/`), with shared infra in `tools/e2e/` (`run-e2e.js`, global setup/teardown, `load-env.ts`, `lib-aliases.js` mapping `@vibe-message/*` to lib sources). They boot the real `AppModule` against real Postgres and Redis on a dedicated test database (its name must contain `test`; it is created before and dropped after the run). Only external services are stubbed: `web-push`, `nodemailer` and `vibe-message` (`tools/e2e/mocks/`).
- `npm run test:e2e` runs everything with coverage; `npm run test:e2e:fast -- apps/gateway/test/auth` runs one folder without coverage. Add a case whenever you change an endpoint.
- **Unit** specs sit next to the code (`*.spec.ts`) and run with `npx nx test <project>` or `npm test` (all projects).
- When a test exposes a bug, keep the assertion of correct behaviour as `it.failing` with a `// KNOWN BUG:` comment until the code is fixed.

## Conventions and guardrails

- Lint: `eslint.config.mjs` (module boundaries, dependency checks, no unused vars except `_`-prefixed). A Husky + lint-staged pre-commit hook runs Prettier and ESLint on staged files. Do not bypass it.
- Commits: Conventional Commits (`feat(gateway): …`, `refactor(worker-service): …`, `fix(frontend): …`, `feat(sdk): …`).
- **Success responses.** `ResponseInterceptor` wraps a handler's return value as `{ success: true, data }`. A handler that already returns an object with a boolean `success` key (most existing ones, and every SDK route) is passed through unchanged, so existing bodies never change shape.
- **Errors.** `GlobalExceptionFilter` turns every error into one body. It stays backward compatible with clients that read `{ success, message }`:

  ```json
  {
    "success": false,
    "statusCode": 403,
    "errorCode": "app.permission-denied",
    "message": "You do not have permission to edit this app",
    "errors": [{ "field": "email", "message": "..." }],
    "path": "/api/apps/app_x",
    "timestamp": "...",
    "correlationId": "<x-request-id>"
  }
  ```

  - `errors` appears only on `common.validation-error`.
  - 5xx responses never expose internal messages. The full error is logged under the same `correlationId`, which is also returned in the `x-request-id` header.

- **Throwing errors in the gateway.**
  - Use `throw CustomExceptionFactory.create(ErrorCodes.X)` from `app/common/exceptions/custom-exception.factory.ts`. Pass a message only when it adds detail, e.g. `create(ErrorCodes.APP_LIMIT_REACHED, 'You have reached your app limit of 5')`.
  - Do not throw Nest's built-in exceptions, and do not hand-build error bodies.
  - Codes live in `@vibe-message/shared-constants` (`ErrorCodes` plus `ERROR_DEFINITIONS` with each code's status and default message). Their format is `<domain>.<kebab-reason>` (`common.not-found`, `auth.invalid-credentials`).
  - Codes are a client contract: add new codes, and never rename or reuse existing ones. Keep the existing human messages, because the frontend and integrators display them.
- Never commit `.env` or real credentials. Read secrets only through `ConfigService` and the config schema.
- After any backend change: `npx nx build @vibe-message/gateway` and/or `@vibe-message/worker-service`, lint, then `npm run test:e2e`. The e2e suites boot the real modules, so they also catch Nest DI errors that only show at startup.

## Keeping this file current

Update this file in the same change whenever you move folders, add a lib, queue, job, env key or public route, or change the auth model. Keep `README.md`, `DEPLOYMENT.md` and `SELF_HOSTING.md` in step when commands, ports or env keys change.
