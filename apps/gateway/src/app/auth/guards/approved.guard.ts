import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { ErrorCodes, UserRole, UserStatus } from '@vibe-message/shared-constants';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';

/** Lets super admins and APPROVED users through; PENDING/BANNED users get 403. */
@Injectable()
export class ApprovedGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user } = context.switchToHttp().getRequest();

    if (!user) {
      throw CustomExceptionFactory.create(ErrorCodes.UNAUTHORIZED);
    }
    if (user.role === UserRole.SUPER_ADMIN) {
      return true;
    }
    if (user.status !== UserStatus.APPROVED) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_ACCOUNT_NOT_APPROVED);
    }
    return true;
  }
}
