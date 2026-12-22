import {
  BadRequestException,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  NotFoundException,
  type ArgumentsHost,
} from '@nestjs/common';
import { ERROR_DEFINITIONS, ErrorCodes } from '@vibe-message/shared-constants';

import { CustomException } from '../exceptions/custom-exception';
import { GlobalExceptionFilter } from './global-exception.filter';

function run(exception: unknown) {
  const json = jest.fn();
  const response = {
    headersSent: false,
    setHeader: jest.fn(),
    status: jest.fn().mockReturnValue({ json }),
  };
  const request = {
    method: 'GET',
    url: '/api/x',
    originalUrl: '/api/x',
    headers: { 'x-request-id': 'req-1' },
  };
  const host = {
    getType: () => 'http',
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;
  new GlobalExceptionFilter().catch(exception, host);
  return { status: response.status.mock.calls[0][0], body: json.mock.calls[0][0] };
}

describe('GlobalExceptionFilter', () => {
  it('renders a CustomException with its own code and message', () => {
    const { status, body } = run(new CustomException('app.not-found', 404, 'App not found'));
    expect(status).toBe(404);
    expect(body).toMatchObject({
      success: false,
      statusCode: 404,
      errorCode: 'app.not-found',
      message: 'App not found',
      path: '/api/x',
      correlationId: 'req-1',
    });
    expect(typeof body.timestamp).toBe('string');
    expect(body.errors).toBeUndefined();
  });

  it('maps Nest exceptions to base codes', () => {
    expect(run(new NotFoundException('nope')).body).toMatchObject({
      errorCode: ErrorCodes.NOT_FOUND,
      message: 'nope',
    });
    expect(run(new HttpException('slow down', HttpStatus.TOO_MANY_REQUESTS)).body).toMatchObject({
      statusCode: 429,
      errorCode: ErrorCodes.TOO_MANY_REQUESTS,
    });
  });

  it('maps ValidationPipe errors to the validation code', () => {
    const { body } = run(new BadRequestException(['a is required', 'b too long']));
    expect(body).toMatchObject({
      statusCode: 400,
      errorCode: ErrorCodes.VALIDATION_ERROR,
      message: 'a is required; b too long',
    });
  });

  it('never leaks internal messages', () => {
    for (const error of [
      new Error('db password is hunter2'),
      new InternalServerErrorException('stack details'),
      new CustomException(ErrorCodes.INTERNAL_ERROR, 500, 'secret detail'),
    ]) {
      const { status, body } = run(error);
      expect(status).toBe(500);
      expect(body.errorCode).toBe(ErrorCodes.INTERNAL_ERROR);
      expect(body.message).toBe(ERROR_DEFINITIONS[ErrorCodes.INTERNAL_ERROR].message);
    }
  });

  it('maps body-parser JSON errors to invalid-json', () => {
    const { status, body } = run({ type: 'entity.parse.failed', status: 400 });
    expect(status).toBe(400);
    expect(body.errorCode).toBe(ErrorCodes.INVALID_JSON);
  });
});
