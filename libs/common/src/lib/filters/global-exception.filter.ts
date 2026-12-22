import { randomUUID } from 'crypto';

import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { ERROR_DEFINITIONS, ErrorCodes, type ErrorCode } from '@vibe-message/shared-constants';
import type { Request, Response } from 'express';

import { CustomException, type FieldErrorDetail } from '../exceptions/custom-exception';

/** Base code used for a framework exception, chosen from its HTTP status. */
const CODE_BY_STATUS: Record<number, ErrorCode> = {
  [HttpStatus.BAD_REQUEST]: ErrorCodes.BAD_REQUEST,
  [HttpStatus.UNAUTHORIZED]: ErrorCodes.UNAUTHORIZED,
  [HttpStatus.FORBIDDEN]: ErrorCodes.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ErrorCodes.NOT_FOUND,
  [HttpStatus.CONFLICT]: ErrorCodes.CONFLICT,
  [HttpStatus.PAYLOAD_TOO_LARGE]: ErrorCodes.PAYLOAD_TOO_LARGE,
  [HttpStatus.TOO_MANY_REQUESTS]: ErrorCodes.TOO_MANY_REQUESTS,
};

const INTERNAL_ERROR_MESSAGE = ERROR_DEFINITIONS[ErrorCodes.INTERNAL_ERROR].message;
const TOO_MANY_REQUESTS_MESSAGE = ERROR_DEFINITIONS[ErrorCodes.TOO_MANY_REQUESTS].message;

interface ResolvedError {
  statusCode: number;
  errorCode: string;
  message: string;
  errors?: FieldErrorDetail[];
}

/** Errors raised by body-parser before a route runs (bad JSON, huge body). */
interface BodyParserError {
  type: string;
  status: number;
}

const isBodyParserError = (e: unknown): e is BodyParserError =>
  typeof e === 'object' &&
  e !== null &&
  typeof (e as BodyParserError).type === 'string' &&
  typeof (e as BodyParserError).status === 'number';

/**
 * Turns every HTTP error into one body shape (backward compatible with the
 * old `{ success, message }` body read by the frontend and the SDK):
 *
 * { success: false, statusCode, errorCode, message, errors?, path, timestamp, correlationId }
 *
 * - errorCode is always a stable code: CustomException's own, or a base
 *   `common.*` code derived from the status for framework exceptions
 *   (HttpException, ThrottlerException, ValidationPipe errors, plain Errors).
 * - 5xx messages are never leaked: a 5xx CustomException shows its code's
 *   catalog message, anything else the generic internal message; the full
 *   error is logged with the correlationId.
 * - correlationId is the request's x-request-id, also sent as a header, so a
 *   client report can be matched to the server log line.
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') {
      return;
    }
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const correlationId = (request.headers['x-request-id'] as string | undefined) || randomUUID();

    const resolved = this.resolve(exception);
    this.log(exception, resolved, request, correlationId);

    if (response.headersSent) {
      return;
    }
    response.setHeader('x-request-id', correlationId);
    response.status(resolved.statusCode).json({
      success: false,
      statusCode: resolved.statusCode,
      errorCode: resolved.errorCode,
      message: resolved.message,
      ...(resolved.errors?.length ? { errors: resolved.errors } : {}),
      path: request.originalUrl || request.url,
      timestamp: new Date().toISOString(),
      correlationId,
    });
  }

  private resolve(exception: unknown): ResolvedError {
    if (exception instanceof CustomException) {
      const statusCode = exception.getStatus();
      if (statusCode >= 500) {
        // Only the catalog text of the code is shown, never the per-throw
        // message, which may embed an internal error.
        const definition = (ERROR_DEFINITIONS as Record<string, { message: string } | undefined>)[
          exception.errorCode
        ];
        return {
          statusCode,
          errorCode: exception.errorCode,
          message: definition?.message ?? INTERNAL_ERROR_MESSAGE,
        };
      }
      return {
        statusCode,
        errorCode: exception.errorCode,
        message: exception.message,
        errors: exception.errors,
      };
    }

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      if (statusCode >= 500) {
        return this.internal(statusCode);
      }
      if (statusCode === HttpStatus.TOO_MANY_REQUESTS) {
        return {
          statusCode,
          errorCode: ErrorCodes.TOO_MANY_REQUESTS,
          message: TOO_MANY_REQUESTS_MESSAGE,
        };
      }
      const validationMessages = this.validationMessages(exception);
      if (validationMessages) {
        return {
          statusCode,
          errorCode: ErrorCodes.VALIDATION_ERROR,
          message: validationMessages.join('; '),
        };
      }
      return {
        statusCode,
        errorCode: CODE_BY_STATUS[statusCode] ?? ErrorCodes.BAD_REQUEST,
        message: this.messageOf(exception),
      };
    }

    if (isBodyParserError(exception) && exception.status < 500) {
      if (exception.type === 'entity.parse.failed') {
        return {
          statusCode: HttpStatus.BAD_REQUEST,
          errorCode: ErrorCodes.INVALID_JSON,
          message: ERROR_DEFINITIONS[ErrorCodes.INVALID_JSON].message,
        };
      }
      if (exception.type === 'entity.too.large') {
        return {
          statusCode: HttpStatus.PAYLOAD_TOO_LARGE,
          errorCode: ErrorCodes.PAYLOAD_TOO_LARGE,
          message: ERROR_DEFINITIONS[ErrorCodes.PAYLOAD_TOO_LARGE].message,
        };
      }
      return {
        statusCode: exception.status,
        errorCode: CODE_BY_STATUS[exception.status] ?? ErrorCodes.BAD_REQUEST,
        message: ERROR_DEFINITIONS[ErrorCodes.BAD_REQUEST].message,
      };
    }

    return this.internal(HttpStatus.INTERNAL_SERVER_ERROR);
  }

  private internal(statusCode: number): ResolvedError {
    return {
      statusCode,
      errorCode: ErrorCodes.INTERNAL_ERROR,
      message: INTERNAL_ERROR_MESSAGE,
    };
  }

  /**
   * ValidationPipe throws a BadRequestException whose body is
   * `{ message: string[] }`; return those messages, or null for other errors.
   */
  private validationMessages(exception: HttpException): string[] | null {
    if (exception.getStatus() !== HttpStatus.BAD_REQUEST) {
      return null;
    }
    const body = exception.getResponse();
    if (typeof body !== 'object' || body === null) {
      return null;
    }
    const message = (body as { message?: unknown }).message;
    return Array.isArray(message) ? message.map(String) : null;
  }

  /** Nest exceptions may carry a string, or { message: string | string[] }. */
  private messageOf(exception: HttpException): string {
    const body = exception.getResponse();
    if (typeof body === 'string') {
      return body;
    }
    const message = (body as { message?: unknown }).message;
    if (Array.isArray(message)) {
      return message.join('; ');
    }
    return typeof message === 'string' ? message : exception.message;
  }

  private log(
    exception: unknown,
    resolved: ResolvedError,
    request: Request,
    correlationId: string
  ): void {
    const where = `${request.method} ${request.originalUrl || request.url}`;
    if (resolved.statusCode >= 500) {
      this.logger.error(
        `[${correlationId}] ${resolved.statusCode} ${resolved.errorCode} at ${where}: ${
          exception instanceof Error ? exception.message : String(exception)
        }`,
        exception instanceof Error ? exception.stack : undefined
      );
      return;
    }
    this.logger.debug(
      `[${correlationId}] ${resolved.statusCode} ${resolved.errorCode} at ${where}: ${resolved.message}`
    );
  }
}
