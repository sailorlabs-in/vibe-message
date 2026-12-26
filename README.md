# Vibe Message (Web Push Notification Platform)

Vibe Message is an FCM-style web push notification platform. Developers create an app in the dashboard, add the [`vibe-message`](https://www.npmjs.com/package/vibe-message) SDK to their website, register browsers for their own user ids and send push notifications, scheduled notifications and drip campaigns from their backend. It runs as a hosted cloud service and as a licensed self-hosted build.

Agents and contributors: read [`AGENTS.md`](./AGENTS.md) for the architecture rules, contracts and guardrails.

---

## Features

- **Apps and credentials**: public app id, public key (browser SDK) and secret key (server SDK), secret rotation, activation toggle.
- **Web push over VAPID**: device registration through the SDK, targeting by your own external user ids or broadcast, silent data pushes, automatic cleanup of expired subscriptions.
- **Scheduling**: one-off scheduled pushes, plus drip campaigns whose steps fire at a local time in each device's own timezone.
- **Visibility**: notification history, per-device delivery logs (`SENT`, `FAILED`, `DELIVERED` reported back by the service worker), payload preview, per-notification stats including clicks and dismissals.
- **Targeting (SDK 1.2)**: topics, device properties and per-device mute, combined with user ids; batch sends (`sendEach`), notification status and cancelling scheduled pushes.
- **Rich notifications and delivery control (SDK 1.2)**: action buttons, badge, tag/renotify and other rich fields; TTL, urgency and collapse keys; idempotent sends; per-app quiet hours (in each device's time zone) and daily frequency caps.
- **In-app inbox (SDK 1.2)**: per-user notification list secured by a server-made user hash.
- **SDK widgets (SDK 1.2)**: soft-ask permission prompt, preference center, foreground toasts, iOS install guide, React bindings (`vibe-message/react`) and the `init` / `test` / `doctor` CLI.
- **Encryption**: SDK payloads are AES-encrypted in transit with the app's keys; stored notification payloads are encrypted at rest.
- **Teams**: share an app with other users as `moderator` or `viewer`.
- **HTTP cron jobs**: scheduled HTTP calls with timezone, timeout, retries, run-now, logs and failure alerts.
- **Administration**: sign-up approval, bans, warnings, per-user app and cron-job limits, retention permission, enterprise license keys, system-wide SMTP and retention settings.
- **Email**: verification, password reset and account notifications.
- **Self-hosted enterprise mode** with license verification, plus Swagger docs at `/docs`.
- **Postman collection** of every endpoint in [`postman/`](./postman): import the collection and an environment, set `adminEmail` / `adminPassword` and run the folders in order.

Planned work lives in `ai_implementation_plans/` and is not implemented yet.

---

## Architecture Overview

Vibe Message is an **Nx monorepo** (npm workspaces) with four applications, the published SDK and shared libraries.

```mermaid
graph TD
    Dashboard[React dashboard: frontend] -->|HTTPS + httpOnly session cookies| GW[NestJS Gateway]
    Site[Customer website + vibe-message SDK] -->|/sdk/* encrypted payloads| GW
    Backend[Customer backend + server SDK] -->|/push/send encrypted payload| GW
    GW -->|SQL| DB[(PostgreSQL)]
    GW <-->|cache, rate limits| Redis[(Redis)]
    GW -->|enqueue jobs| BullMQ[BullMQ queues in Redis]

    subgraph Background Processing
        BullMQ --> Worker[NestJS Worker Service]
        Worker -->|VAPID web push| PushSvc[Browser push services]
        Worker -->|Nodemailer SMTP| SMTP[SMTP server]
        Worker -->|HTTP cron calls| Targets[Customer endpoints]
    end
    PushSvc --> SW[Service worker push-sw.js]
    SW -->|/sdk/track| GW
```

---

## Application Structure

### 1. `apps/gateway` (NestJS HTTP API)

- **Stack**: NestJS 11, TypeORM, BullMQ (producer only), Swagger.
- **Port**: `GATEWAY_PORT` (falls back to `PORT`, then 3201). Routes are under `/api` (except in cloud production, where the ingress strips it). Swagger at `/docs`.
- **Purpose**: dashboard API, SDK API, push intake. It stores rows and enqueues jobs; it never delivers pushes, sends mail or runs crons itself. In self-hosted mode it also serves the built frontend.
- **Layout** (`src/app/`): each domain module only exposes services; every HTTP controller lives in `rest/`.

```
src/
├── main.ts
└── app/
    ├── app.module.ts
    ├── auth/        # cookie sessions, guards (auth, approved, roles)
    ├── users/       # users, warnings, enterprise keys, super-admin seed
    ├── apps/        # apps, members, credentials
    ├── devices/     # device registration
    ├── push/        # notification intake, history, logs
    ├── drip/        # drip campaigns
    ├── http-cron/   # cron-job CRUD and scheduling
    ├── email/       # enqueues mail jobs
    ├── system/      # system settings, internal notification app
    ├── admin/       # super-admin operations
    ├── health/      # GET /health
    └── rest/        # RestModule: controllers/ and dtos/
```

### 2. `apps/worker-service` (NestJS background processor)

- **Stack**: NestJS 11, BullMQ consumers, web-push, Nodemailer, EJS templates.
- **Port**: `WORKER_PORT` (default 3203 in dev; containers set 3201), `GET /health` only.
- **Layout** (`src/app/`), one feature module per queue:
  - `push/`: delivers web pushes to every targeted device and writes delivery logs.
  - `scheduler/`: nightly retention cleanup and the per-minute scheduler for scheduled pushes and drip campaigns.
  - `http-cron/`: runs HTTP cron jobs, records logs, sends failure alerts.
  - `email/`: renders EJS templates (`src/assets/templates`) and sends SMTP mail.
  - `notifications/`: sends internal notifications to dashboard users.

### 3. `apps/frontend` (React dashboard)

- **Stack**: Vite 5, React 18, Redux Toolkit, React Router 6, Tailwind CSS 3, Axios. Port 3200.
- **Purpose**: landing page, developer docs, sign-up/login, the app dashboard and the super-admin console. Code is organised by feature in `src/features/<domain>/`.

### 4. `apps/notification-demo` (Next.js demo)

- **Stack**: Next.js 16, React 19, Tailwind 4. Port 3202. Served at `/demo-app` in the cloud.
- **Purpose**: try registration and push sending with your own app credentials.

### 5. `libs/` (shared libraries)

```
libs/
├── sdk/               # vibe-message: the published npm SDK (client + server + CLI)
├── common/            # @vibe-message/common: exception filter, response interceptor, request id, payload crypto
├── config/            # @vibe-message/config: ConfigModule, zod env schema, namespaced configs
├── logger/            # @vibe-message/logger: pino logger module
├── shared-constants/  # @vibe-message/shared-constants: ErrorCodes, enums, shared types
├── modules/
│   ├── queues/        # @vibe-message/queues: queue and job names, payloads, job options
│   ├── redis/         # @vibe-message/redis: global RedisModule / RedisService
│   └── web-push/      # @vibe-message/web-push: VAPID keys and push sending
└── persistence/
    └── database/      # @vibe-message/database: TypeORM module, entities, migrations
```

---

## Authentication

- **Dashboard**: `POST /api/auth/login` (password RSA-encrypted with the key from `GET /api/crypto/public-key`) sets httpOnly session cookies: a 15-minute access token and a rotating refresh token (`POST /api/auth/refresh`, `POST /api/auth/logout`). New cloud accounts are `PENDING` until a super admin approves them.
- **Browser SDK**: identified by app id + public key; the registration payload is AES-encrypted with the public key.
- **Server SDK**: identified by app id + secret key; the push payload is AES-encrypted with the secret key. Never ship the secret key to a browser.

## API responses

Successful calls return `{ "success": true, "data": ... }`. Every error has the same shape, which keeps the `success` and `message` fields older clients rely on:

```json
{
  "success": false,
  "statusCode": 404,
  "errorCode": "common.not-found",
  "message": "App not found",
  "path": "/api/apps/app_123",
  "timestamp": "2026-12-22T10:00:00.000Z",
  "correlationId": "ce6a521c-9a84-421f-b92b-90028c421cc2"
}
```

- `errorCode` is a stable code from the `ErrorCodes` catalog in `@vibe-message/shared-constants`, formatted `<domain>.<reason>`.
- Validation failures also include `errors: [{ field, message }]`.
- `correlationId` matches the `x-request-id` response header and the server log entry.

---

## Database & Broker Ownership

### PostgreSQL

- **Users and governance**: users, roles and statuses, limits, warnings, enterprise keys, system settings.
- **Apps**: apps, members, device tokens (subscriptions, external user ids, timezones).
- **Notifications**: notifications (encrypted payloads, schedules, targets), delivery logs, drip campaigns, steps and sent logs.
- **Cron jobs**: HTTP cron jobs and their run logs.

The schema is managed by TypeORM migrations that run on boot (`libs/persistence/database/src/lib/migrations`).

### Redis

- **BullMQ**: queues `push-notification`, `scheduler-cron`, `mail-queue`, `http-cron-queue`.
- **Rate limiting** storage, the app lookup cache, email-verification and password-reset tokens, and the shared VAPID key pair.

---

## Workflow & Communication Flows

### 1. Sending a push

1. The customer backend calls `server.notification(...)`; the SDK posts `{ appId, payload }` (encrypted with the secret key) to `POST /api/push/send`.
2. The **Gateway** decrypts and validates it, stores an encrypted `notifications` row and adds a `deliver-push` job to `push-notification` (delayed if scheduled within 24 hours).
3. The gateway answers immediately with the notification id.
4. The **Worker** loads the targeted active devices, sends a VAPID web push to each, and writes a delivery log per device. Expired subscriptions are deactivated.
5. The service worker on the device shows the notification and reports `DELIVERED` or `FAILED` to `POST /api/sdk/track`.

### 2. Drip campaigns and scheduled pushes

Every minute the worker's `timezone-drip-scheduler` job enqueues scheduled pushes that are due, and sends each drip step to every device whose local time matches the step time and whose anchor date plus the step delay has passed.

### 3. Account approval

1. A user signs up; the **Gateway** stores a `PENDING` user and enqueues a `verify-email` mail job.
2. A super admin approves the user in the console; the gateway enqueues an `account-approved` mail and pushes an in-dashboard notification through the internal app.

---

## Quick Reference Scripts

Run these from the root directory, after `npm install` and copying `.env.example` to `.env`. PostgreSQL and Redis must be running (`docker compose up -d postgres redis` starts both).

- **Serving apps (development)**:
  ```bash
  npm run serve-all
  ```
- **Serving in self-hosted mode**:
  ```bash
  npm run serve:self
  ```
- **Serving a single app**:
  ```bash
  npm run serve:gateway
  npm run serve:worker-service
  npm run serve:frontend
  npm run serve:notification-demo
  ```
- **Running production builds** (gateway + worker):
  ```bash
  npm run build-all:prod && npm run preview-all
  ```
- **Building all apps**:
  ```bash
  npm run build-all
  ```
- **Linting all projects**:
  ```bash
  npm run lint:all
  ```
- **E2E tests**:
  ```bash
  npm run test:e2e
  ```

The super admin is created on first boot from `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD`. Deployment: [`DEPLOYMENT.md`](./DEPLOYMENT.md). Self-hosting: [`SELF_HOSTING.md`](./SELF_HOSTING.md).

## License

See [`LICENSE.md`](./LICENSE.md) and [`TERMS_OF_SERVICE.md`](./TERMS_OF_SERVICE.md). The SDK in `libs/sdk` is MIT licensed.
