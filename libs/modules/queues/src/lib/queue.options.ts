import { type QueueName, QueueNames } from './queue.constants';
import type { QueueJobOptions, QueueRegistration } from './queue.types';

const DAY = 86400;
const WEEK = 604800;

/** Default job options per queue (unchanged from the single-server app). */
export const QUEUE_JOB_OPTIONS: Record<QueueName, QueueJobOptions> = {
  [QueueNames.PUSH]: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 3000 },
    removeOnComplete: { count: 1000, age: DAY },
    removeOnFail: { count: 5000, age: WEEK },
  },
  [QueueNames.SCHEDULER_CRON]: {
    attempts: 2,
    backoff: { type: 'fixed', delay: 5000 },
    removeOnComplete: { count: 200, age: DAY },
    removeOnFail: { count: 500, age: WEEK },
  },
  [QueueNames.MAIL]: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { count: 500, age: DAY },
    removeOnFail: { count: 1000, age: WEEK },
  },
  [QueueNames.HTTP_CRON]: {
    // Retries are handled by the processor according to each cron job's settings.
    attempts: 1,
    removeOnComplete: { count: 2000, age: DAY },
    removeOnFail: { count: 5000, age: WEEK },
  },
};

/**
 * Arguments for `BullModule.registerQueue(...queueRegistrations())`.
 * Pass queue names to register a subset.
 */
export const queueRegistrations = (
  names: readonly QueueName[] = Object.values(QueueNames)
): QueueRegistration[] =>
  names.map((name) => ({ name, defaultJobOptions: QUEUE_JOB_OPTIONS[name] }));
