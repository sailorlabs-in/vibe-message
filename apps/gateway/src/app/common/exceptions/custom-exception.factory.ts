import { CustomException, type FieldErrorDetail } from '@vibe-message/common';
import { ERROR_DEFINITIONS, type ErrorCode } from '@vibe-message/shared-constants';

/**
 * Creates the gateway's HTTP errors from the shared error catalog, so every
 * response carries a stable `errorCode`. Throw these instead of Nest's
 * built-in exceptions:
 *
 *   throw CustomExceptionFactory.create(ErrorCodes.APP_NOT_FOUND);
 *   throw CustomExceptionFactory.create(ErrorCodes.CRON_JOB_NOT_FOUND, `Cron job #${id} not found`);
 *
 * Pass a message only when it carries detail the catalog message lacks; the
 * frontend and the SDK show `message` to users.
 */
export class CustomExceptionFactory {
  static create(
    code: ErrorCode,
    message?: string,
    statusCode?: number,
    errors?: FieldErrorDetail[]
  ): CustomException {
    const definition = ERROR_DEFINITIONS[code];
    return new CustomException(
      code,
      statusCode ?? definition.status,
      message ?? definition.message,
      errors
    );
  }
}
