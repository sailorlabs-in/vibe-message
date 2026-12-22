import type { HttpMethod } from '@vibe-message/database';

/** Fields accepted when creating a cron job; HttpCronService validates and clamps them. */
export interface CreateCronJobInput {
  title: string;
  url: string;
  method?: HttpMethod;
  schedule: string;
  timezone?: string;
  headers?: Record<string, string>;
  body?: string;
  timeout_seconds?: number;
  retries?: number;
  is_enabled?: boolean;
  notify_on_failure?: boolean;
}

export type UpdateCronJobInput = Partial<CreateCronJobInput>;
