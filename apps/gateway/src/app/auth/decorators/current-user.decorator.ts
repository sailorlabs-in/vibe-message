import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { JwtPayload } from '@vibe-message/shared-constants';

/** The JWT claims set by JwtAuthGuard: `{ userId, email, role, status }`. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): JwtPayload => ctx.switchToHttp().getRequest().user
);
