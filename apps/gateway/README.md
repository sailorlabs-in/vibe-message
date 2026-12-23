# @vibe-message/gateway

NestJS HTTP API of Vibe Message: the dashboard API, the SDK API and push intake. It stores rows and **enqueues** BullMQ jobs; delivery, mail and cron execution happen in [`apps/worker-service`](../worker-service/README.md). Architecture rules: [`AGENTS.md`](../../AGENTS.md).

- Port: `GATEWAY_PORT`, falling back to `PORT`, then `3201`.
- Prefix: `/api`, except in cloud production (`NODE_ENV=production`, not self-hosted), where the ingress strips `/api`.
- Swagger: `/docs` (basic auth `SWAGGER_USER` / `SWAGGER_PASS`). In self-hosted mode the licensing routes are hidden.
- Boot: in self-hosted mode verifies `ENTERPRISE_KEY` against `VIBE_MAIN_SERVER_URL/user/verify-license` and exits on failure; runs migrations; seeds the super admin and the internal `Admin Panel Notifications` app; encrypts any legacy plain-text notification payloads; serves `apps/frontend/dist` when self-hosted.

## Run

From the repo root, with `.env` at the root (see `.env.example`), PostgreSQL and Redis running:

```bash
npx nx serve @vibe-message/gateway     # watch mode
npx nx build @vibe-message/gateway     # production build into apps/gateway/dist
node apps/gateway/dist/main.js         # run the build
```

Run the worker as well, or nothing gets delivered.

## Layout

```
src/
├── main.ts
└── app/
    ├── app.module.ts
    ├── common/exceptions/   # CustomExceptionFactory
    ├── auth/  users/  apps/  devices/  push/  drip/  http-cron/  email/  system/  admin/   # services only
    ├── health/              # GET /health
    └── rest/                # RestModule: every controller + dtos/{request,response}
test/                        # e2e suites
```

## Endpoints

Paths below omit the `/api` prefix. Guards: **JWT** = `AuthGuard` (Bearer token), **Approved** = `ApprovedGuard`, **Super** = `RolesGuard` with `SUPER_ADMIN`.

### Public SDK and integration API (contract: never break)

| Method | Path                               | Auth                                           | Purpose                                                                            |
| ------ | ---------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------- |
| GET    | `/sdk/vapid-public-key`            | none                                           | VAPID public key for `PushManager.subscribe`                                       |
| POST   | `/sdk/register-device`             | app id + payload encrypted with the public key | Register or refresh a device for an external user                                  |
| POST   | `/sdk/unregister-device`           | app id + payload encrypted with the public key | Deactivate a user's device(s)                                                      |
| POST   | `/sdk/track`                       | none                                           | Service worker reports `DELIVERED` / `FAILED` for a `notificationLogId`            |
| POST   | `/push/send`                       | app id + payload encrypted with the secret key | Send or schedule a push (`notification`, `targets.externalUserIds`, `scheduledAt`) |
| GET    | `/user/verify-license?licenseKey=` | none                                           | License check used by self-hosted installs (403 in self-hosted mode)               |
| GET    | `/health`                          | none                                           | DB, Redis, queue counts, cron schedulers, process info                             |

### Auth (`/auth`)

| Method | Path                        | Auth | Purpose                                                         |
| ------ | --------------------------- | ---- | --------------------------------------------------------------- |
| POST   | `/auth/signup`              | none | Create an account (`PENDING` in cloud), send verification email |
| POST   | `/auth/login`               | none | Returns `{ token, user }`                                       |
| GET    | `/auth/me`                  | JWT  | Current user                                                    |
| PATCH  | `/auth/profile`             | JWT  | Update name / email                                             |
| PATCH  | `/auth/change-password`     | JWT  | Change password                                                 |
| DELETE | `/auth/account`             | JWT  | Delete own account (not for super admins)                       |
| POST   | `/auth/forgot-password`     | none | Email a reset link                                              |
| POST   | `/auth/reset-password`      | none | Reset with the emailed token                                    |
| POST   | `/auth/verify-email`        | none | Verify with the emailed token                                   |
| POST   | `/auth/resend-verification` | none | Resend the verification email                                   |

### Apps (`/apps`, JWT + Approved unless noted)

| Method               | Path                                                      | Purpose                                                                                      |
| -------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| GET                  | `/apps`                                                   | Own and shared apps (`?userId=` for super admins)                                            |
| POST                 | `/apps`                                                   | Create an app (checks the app limit)                                                         |
| GET                  | `/apps/system/public`                                     | Public credentials of the internal notifications app (JWT only)                              |
| GET                  | `/apps/user/warnings`                                     | Warnings of the current user (JWT only)                                                      |
| GET / PATCH / DELETE | `/apps/:id`                                               | Read with stats / update (name, description, `is_active`, `retention_days`) / delete (owner) |
| POST                 | `/apps/:id/rotate-secret`                                 | Rotate the secret key (owner)                                                                |
| POST                 | `/apps/:id/push`                                          | Send or schedule a push from the dashboard (not viewers)                                     |
| GET / DELETE         | `/apps/:id/notifications`                                 | History (`?scheduled=true` for upcoming) / clear all                                         |
| DELETE               | `/apps/:id/notifications/:notificationId`                 | Delete one notification                                                                      |
| GET                  | `/apps/:id/notifications/:notificationId/preview-payload` | Decrypted payload                                                                            |
| GET                  | `/apps/:id/notifications/:notificationId/logs`            | Per-device delivery logs                                                                     |
| GET / DELETE         | `/apps/:id/subscribers`                                   | Devices / remove all devices                                                                 |
| GET / POST           | `/apps/:id/drip-campaign`                                 | Read / save the drip campaign and its steps                                                  |
| GET / POST           | `/apps/:id/members`                                       | List / share by email with a role (owner)                                                    |
| PATCH / DELETE       | `/apps/:id/members/:userId`                               | Change role / remove (owner)                                                                 |

### HTTP cron jobs (`/cron-jobs`, JWT + Approved)

`GET /cron-jobs`, `POST /cron-jobs`, `GET|PATCH|DELETE /cron-jobs/:id`, `POST /cron-jobs/:id/run`, `PATCH /cron-jobs/:id/toggle`, `GET /cron-jobs/:id/logs?limit=`.

### Enterprise keys (`/user`, JWT; disabled in self-hosted mode)

`POST /user/enterprise-key/request`, `POST /user/enterprise-key/shuffle`.

### System (`/system`)

| Method | Path                      | Auth        | Purpose                                                                           |
| ------ | ------------------------- | ----------- | --------------------------------------------------------------------------------- |
| GET    | `/system/public-settings` | none        | AES-encrypted `{ is_self_hosted, hide_forgot_password, hide_email_verification }` |
| GET    | `/system/settings`        | JWT         | Retention, SMTP (password masked) and toggles                                     |
| PUT    | `/system/settings`        | JWT + Super | Update them (SMTP only when not set by env)                                       |

### Super admin (`/admin`, JWT + Super)

`GET /admin/notifications`, `GET /admin/users?status=`, `PATCH /admin/users/:id/status`, `PATCH /admin/users/:id/role`, `PATCH /admin/users/:id/retention-permission`, `PATCH /admin/users/:id/app-limit`, `PATCH /admin/users/:id/cron-job-limit`, `POST /admin/users/:id/warn`, `DELETE /admin/users/:id`, `DELETE /admin/devices`, `POST|DELETE /admin/users/:id/enterprise-key`.

## Errors

Throw `CustomExceptionFactory.create(ErrorCodes.X[, message])`; never Nest built-in exceptions. The body stays compatible with clients reading `{ success, message }` and adds `errorCode`, `statusCode`, `path`, `timestamp`, `correlationId`.

## Tests

```bash
npm run test:e2e                     # e2e suites on a fresh test database
npx nx test @vibe-message/gateway    # unit specs
```

Schema changes go into TypeORM migrations in `libs/persistence/database` (the pre-migration SQL scripts now live, for history only, in `libs/persistence/database/legacy-sql/`).
