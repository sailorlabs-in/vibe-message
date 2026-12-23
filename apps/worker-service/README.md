# @vibe-message/worker-service

NestJS background processor of Vibe Message. It consumes every BullMQ queue the gateway produces and owns all repeatable jobs. Architecture rules: [`AGENTS.md`](../../AGENTS.md).

- Port: `WORKER_PORT` (default `3203` in development; Docker/k8s set `3201`), exposing only `GET /health`.
- Shares the root `.env`, the database (`@vibe-message/database`, migrations run on boot) and Redis with the gateway.
- VAPID keys come from `@vibe-message/web-push`, so gateway and worker always use the same pair.

> **Warning:** starting the worker against a real database runs the nightly retention cleanup (deletes expired notifications), sends due scheduled pushes and drip steps to real devices every minute, and fires every enabled HTTP cron job.

## Run

```bash
npx nx serve @vibe-message/worker-service     # watch mode
npx nx build @vibe-message/worker-service     # production build into apps/worker-service/dist
node apps/worker-service/dist/main.js
```

## Queues and modules

| Module (`src/app/`) | Queue               | Jobs                                                                      | What it does                                                                                                                                                                                                                                                                                                                                          |
| ------------------- | ------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `push/`             | `push-notification` | `deliver-push`                                                            | Loads the notification and the active (optionally targeted) devices, sends a VAPID push to each with retries, writes `notification_logs`, deactivates devices on HTTP 410. Concurrency `PUSH_WORKER_CONCURRENCY` (default 5). Drains the legacy `vibe:push_queue` Redis list on boot.                                                                 |
| `scheduler/`        | `scheduler-cron`    | `midnight-cleanup` (`0 0 * * *`), `timezone-drip-scheduler` (`* * * * *`) | Registers both repeatable jobs on boot (`system-midnight-cleanup`, `system-timezone-scheduler`). Cleanup deletes notifications older than each app's retention (default from `system_settings`, 14 days). The scheduler enqueues due scheduled pushes from the last 24 h and sends drip steps whose local time has arrived in each device's timezone. |
| `http-cron/`        | `http-cron-queue`   | `execute-http-cron`                                                       | Syncs a repeatable scheduler (`http-cron-<id>`) for every enabled job on boot. Runs the HTTP call with timeout and retries, stores a `cron_job_logs` row, updates the job's last-run fields and failure counter, and sends a failure alert when `notify_on_failure` is set.                                                                           |
| `email/`            | `mail-queue`        | `send-mail`                                                               | Renders `src/assets/templates/<template>.ejs` and sends it with Nodemailer. SMTP comes from `SMTP_*` env vars, otherwise from `system_settings`.                                                                                                                                                                                                      |
| `notifications/`    | —                   | —                                                                         | Sends internal pushes (cron failure alerts) to dashboard users through the `Admin Panel Notifications` app, using the server SDK against the gateway at `NOTIFICATION_URL`. The app is found, never created, here.                                                                                                                                    |
| `health/`           | —                   | —                                                                         | `GET /health`                                                                                                                                                                                                                                                                                                                                         |

Mail templates: `account-approved`, `account-banned`, `account-warning`, `app-limit-updated`, `app-shared-access`, `reset-password`, `verify-email`.

## Adding a job

1. Add the queue (if new), job name and payload type in `libs/modules/queues`.
2. Enqueue it from a gateway service.
3. Handle the `job.name` in the matching processor here, keeping the logic in a service.
