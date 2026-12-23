import type { Logger } from '@nestjs/common';
import { HttpException } from '@nestjs/common';
import { ErrorCodes } from '@vibe-message/shared-constants';

import { CustomExceptionFactory } from '../exceptions/custom-exception.factory';

/**
 * Re-throws HTTP errors unchanged and turns anything else into
 * `common.internal-error` after logging it. Used by the public SDK/server
 * endpoints, which always answered unknown failures with a plain 500.
 */
export function rethrowAsHttpError(error: unknown, logger: Logger, context: string): never {
  if (error instanceof HttpException) {
    throw error;
  }
  const message = error instanceof Error ? error.message : String(error);
  logger.error(`${context}: ${message}`, error instanceof Error ? error.stack : undefined);
  throw CustomExceptionFactory.create(ErrorCodes.INTERNAL_ERROR);
}
