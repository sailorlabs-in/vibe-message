import { HttpException, type HttpExceptionOptions } from '@nestjs/common';

/** One invalid input field, as returned in a validation error's `errors`. */
export interface FieldErrorDetail {
  field: string;
  message: string;
}

/**
 * An HTTP error with a stable machine-readable `errorCode` (see
 * `ErrorCodes` in @vibe-message/shared-constants). Apps create these through
 * their error catalog (CustomExceptionFactory in the gateway);
 * GlobalExceptionFilter turns them into the standard error body.
 */
export class CustomException extends HttpException {
  readonly timestamp = new Date();

  constructor(
    readonly errorCode: string,
    statusCode: number,
    message: string,
    readonly errors?: FieldErrorDetail[],
    options?: HttpExceptionOptions
  ) {
    super(message, statusCode, options);
  }

  /** Alias of `errorCode`, kept for parity with chat-app's CustomException. */
  get code(): string {
    return this.errorCode;
  }
}
