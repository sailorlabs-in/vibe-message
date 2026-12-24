import type { QueueName } from './queue.constants';

export interface PushJobPayload {
  notificationId: number;
  appId: number;
  targetUserIds?: string[];
  /** True when dispatched by the worker's minute scheduler after claiming `dispatched_at`. */
  fromScheduler?: boolean;
  /** Limits delivery to these device ids (drip steps target the due devices, not every device of a user). */
  targetDeviceIds?: number[];
  /**
   * Re-queued by the worker at the end of the app's quiet hours for these devices:
   * deliver even though the notification is already dispatched, and skip the quiet-hours check.
   */
  deferred?: boolean;
}

export interface HttpCronJobPayload {
  cronJobId: number;
  isManual?: boolean;
}

/** EJS templates rendered by the worker (`assets/templates/<template>.ejs`). */
export type MailTemplate =
  | 'account-approved'
  | 'account-banned'
  | 'account-warning'
  | 'app-limit-updated'
  | 'app-shared-access'
  | 'reset-password'
  | 'verify-email';

export interface MailJobPayload {
  to: string;
  template: MailTemplate;
  data: Record<string, unknown>;
}

/** Plain-object subset of BullMQ `JobsOptions` (keeps this lib free of bullmq). */
export interface QueueJobOptions {
  attempts?: number;
  backoff?: { type: 'exponential' | 'fixed'; delay: number };
  removeOnComplete?: { count: number; age: number };
  removeOnFail?: { count: number; age: number };
}

export interface QueueRegistration {
  name: QueueName;
  defaultJobOptions: QueueJobOptions;
}
