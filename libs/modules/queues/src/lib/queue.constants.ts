/** BullMQ queue names. The Redis names are unchanged from the single-server app. */
export const QueueNames = {
  PUSH: 'push-notification',
  SCHEDULER_CRON: 'scheduler-cron',
  MAIL: 'mail-queue',
  HTTP_CRON: 'http-cron-queue',
} as const;

export type QueueName = (typeof QueueNames)[keyof typeof QueueNames];

/** Jobs on `QueueNames.PUSH`. */
export const PushJobs = {
  DELIVER: 'deliver-push',
} as const;

/** Repeatable jobs on `QueueNames.SCHEDULER_CRON`. */
export const CronJobs = {
  CLEANUP: 'midnight-cleanup',
  SCHEDULER: 'timezone-drip-scheduler',
} as const;

/** Jobs on `QueueNames.HTTP_CRON`. */
export const HttpCronJobs = {
  EXECUTE: 'execute-http-cron',
} as const;

/** Jobs on `QueueNames.MAIL`. */
export const MailJobs = {
  SEND: 'send-mail',
} as const;

export type PushJobName = (typeof PushJobs)[keyof typeof PushJobs];
export type CronJobName = (typeof CronJobs)[keyof typeof CronJobs];
export type HttpCronJobName = (typeof HttpCronJobs)[keyof typeof HttpCronJobs];
export type MailJobName = (typeof MailJobs)[keyof typeof MailJobs];

/** Job scheduler (repeatable job) ids. */
export const SchedulerIds = {
  MIDNIGHT_CLEANUP: 'system-midnight-cleanup',
  TIMEZONE_SCHEDULER: 'system-timezone-scheduler',
} as const;

/** Scheduler id of the repeatable job for one HTTP cron job. */
export const httpCronSchedulerId = (cronJobId: number | string): string => `http-cron-${cronJobId}`;
