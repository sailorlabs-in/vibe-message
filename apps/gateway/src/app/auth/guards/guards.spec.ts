import type { ExecutionContext } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { CustomException } from '@vibe-message/common';
import { ErrorCodes } from '@vibe-message/shared-constants';
import * as jwt from 'jsonwebtoken';

import { ApprovedGuard } from './approved.guard';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';

const contextFor = (request: Record<string, unknown>): ExecutionContext =>
  ({
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => undefined,
    getClass: () => undefined,
  }) as unknown as ExecutionContext;

const codeOf = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (e) {
    return e instanceof CustomException ? e.errorCode : 'not-custom';
  }
  return undefined;
};

describe('JwtAuthGuard', () => {
  const config = { getOrThrow: () => 'secret' } as unknown as ConfigService;
  const guard = new JwtAuthGuard(config);

  it('rejects a missing token with auth.token-missing (401)', () => {
    expect(codeOf(() => guard.canActivate(contextFor({ headers: {} })))).toBe(
      ErrorCodes.AUTH_TOKEN_MISSING
    );
  });

  it('rejects an invalid token with auth.invalid-token', () => {
    const ctx = contextFor({ headers: { authorization: 'Bearer nope' } });
    expect(codeOf(() => guard.canActivate(ctx))).toBe(ErrorCodes.AUTH_INVALID_TOKEN);
  });

  it('accepts a valid token and sets request.user', () => {
    const token = jwt.sign(
      { userId: 1, email: 'a@b.c', role: 'ADMIN', status: 'APPROVED' },
      'secret'
    );
    const request: Record<string, unknown> = { headers: { authorization: `Bearer ${token}` } };
    expect(guard.canActivate(contextFor(request))).toBe(true);
    expect((request.user as { userId: number }).userId).toBe(1);
  });
});

describe('ApprovedGuard', () => {
  const guard = new ApprovedGuard();

  it('lets super admins and approved users through', () => {
    expect(
      guard.canActivate(contextFor({ user: { role: 'SUPER_ADMIN', status: 'PENDING' } }))
    ).toBe(true);
    expect(guard.canActivate(contextFor({ user: { role: 'ADMIN', status: 'APPROVED' } }))).toBe(
      true
    );
  });

  it('rejects pending users with auth.account-not-approved', () => {
    const ctx = contextFor({ user: { role: 'ADMIN', status: 'PENDING' } });
    expect(codeOf(() => guard.canActivate(ctx))).toBe(ErrorCodes.AUTH_ACCOUNT_NOT_APPROVED);
  });
});

describe('RolesGuard', () => {
  it('rejects users without the required role', () => {
    const reflector = new Reflector();
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['SUPER_ADMIN']);
    const guard = new RolesGuard(reflector);
    const ctx = contextFor({ user: { role: 'ADMIN' } });
    expect(codeOf(() => guard.canActivate(ctx))).toBe(ErrorCodes.AUTH_INSUFFICIENT_PERMISSIONS);
  });
});
