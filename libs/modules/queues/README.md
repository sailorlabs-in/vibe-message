# @vibe-message/queues

BullMQ contract between the gateway (producer) and the worker (consumer) (`type:infra`, no Nest dependencies).

- `QueueNames`: `PUSH` (`push-notification`), `SCHEDULER_CRON` (`scheduler-cron`), `MAIL` (`mail-queue`), `HTTP_CRON` (`http-cron-queue`). The Redis names match running deployments: never rename them.
- Job names: `PushJobs.DELIVER` (`deliver-push`), `CronJobs.CLEANUP` (`midnight-cleanup`), `CronJobs.SCHEDULER` (`timezone-drip-scheduler`), `HttpCronJobs.EXECUTE` (`execute-http-cron`), `MailJobs.SEND` (`send-mail`).
- Payloads: `PushJobPayload`, `HttpCronJobPayload`, `MailJobPayload` (`MailTemplate` lists the EJS templates).
- `QUEUE_JOB_OPTIONS` and `queueRegistrations()` give each queue its default job options for `BullModule.registerQueue`.
- Repeatable scheduler ids: `SchedulerIds.MIDNIGHT_CLEANUP`, `SchedulerIds.TIMEZONE_SCHEDULER`, `httpCronSchedulerId(id)`.

To add a job: add the name and payload type here, enqueue it from a gateway service, handle `job.name` in the worker processor.
