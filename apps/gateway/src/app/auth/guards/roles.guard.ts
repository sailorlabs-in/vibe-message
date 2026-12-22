import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorCodes, type UserRole } from '@vibe-message/shared-constants';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import { ROLES_KEY } from '../decorators/roles.decorator';

/** Allows the request only when the user has one of the `@Roles(...)` roles. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();
    if (!user) {
      throw CustomExceptionFactory.create(ErrorCodes.UNAUTHORIZED);
    }
    if (!requiredRoles.includes(user.role)) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_INSUFFICIENT_PERMISSIONS);
    }
    return true;
  }
}
