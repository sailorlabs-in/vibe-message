import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorCodes, type JwtPayload } from '@vibe-message/shared-constants';
import type { Request } from 'express';
import * as jwt from 'jsonwebtoken';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';

/** Authenticates dashboard calls from the `Authorization: Bearer <jwt>` header. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_TOKEN_MISSING);
    }

    const token = authHeader.substring(7);
    try {
      const secret = this.configService.getOrThrow<string>('auth.jwtSecret');
      request.user = jwt.verify(token, secret) as JwtPayload;
      return true;
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        throw CustomExceptionFactory.create(ErrorCodes.AUTH_INVALID_TOKEN);
      }
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_AUTHENTICATION_FAILED);
    }
  }
}
