import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { ErrorCodes, type JwtPayload } from '@vibe-message/shared-constants';
import type { Request } from 'express';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import { AuthCookieService } from '../services/auth-cookie.service';
import { AuthService } from '../services/auth.service';

/**
 * Authenticates dashboard calls from the signed httpOnly access-token cookie
 * (`vm_at`). An expired token answers 401 `auth.invalid-token`; the client then
 * calls POST /auth/refresh and retries.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly authService: AuthService,
    private readonly cookieService: AuthCookieService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    const token = this.cookieService.getAccessToken(request);
    if (!token) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_TOKEN_MISSING);
    }
    request.user = await this.authService.validateAccessToken(token);
    return true;
  }
}
