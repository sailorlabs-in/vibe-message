import type {
  CreateCronJobInput,
  UpdateCronJobInput,
} from '../../../http-cron/types/http-cron.types';

/**
 * Bodies of POST/PATCH /cron-jobs. These stay plain types on purpose:
 * HttpCronService validates and clamps every field itself, and these
 * endpoints never ran class-validator, so their behaviour is unchanged.
 */
export type CreateCronJobDto = CreateCronJobInput;
export type UpdateCronJobDto = UpdateCronJobInput;
