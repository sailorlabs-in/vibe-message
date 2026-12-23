import type { ExecutionContext } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { CustomException } from '@vibe-message/common';
import { ErrorCodes } from '@vibe-message/shared-constants';
import type { Response } from 'express';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import { AuthCookieService } from '../services/auth-cookie.service';
import type { AuthService } from '../services/auth.service';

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
  const config = {
    getOrThrow: () => ({
      cookieSecret: 'cookie-secret',
      cookieSecure: false,
      cookieSameSite: 'lax',
    }),
  } as unknown as ConfigService;
  const cookies = new AuthCookieService(config);
  const claims = { userId: 1, email: 'a@b.c', role: 'ADMIN', status: 'APPROVED', sid: 's1' };
  const authService = {
    validateAccessToken: jest.fn(async (token: string) => {
      if (token !== 'good-token') {
        throw CustomExceptionFactory.create(ErrorCodes.AUTH_INVALID_TOKEN);
      }
      return claims;
    }),
  } as unknown as AuthService;
  const guard = new JwtAuthGuard(authService, cookies);

  /** The Cookie header a browser sends back after setSessionCookies. */
  const cookieHeaderFor = (accessToken: string): string => {
    const set: string[] = [];
    const res = {
      cookie: (name: string, value: string) => set.push(`${name}=${encodeURIComponent(value)}`),
    } as unknown as Response;
    cookies.setSessionCookies(res, {
      persistent: false,
      accessToken,
      accessTokenExpiresIn: 60,
    });
    return set.join('; ');
  };

  const codeOfAsync = async (promise: Promise<unknown>): Promise<string | undefined> => {
    try {
      await promise;
    } catch (e) {
      return e instanceof CustomException ? e.errorCode : 'not-custom';
    }
    return undefined;
  };

  it('rejects a request without the cookie with auth.token-missing (401)', async () => {
    expect(await codeOfAsync(guard.canActivate(contextFor({ headers: {} })))).toBe(
      ErrorCodes.AUTH_TOKEN_MISSING
    );
  });

  it('ignores a Bearer header (dashboard auth is cookie-only)', async () => {
    const ctx = contextFor({ headers: { authorization: 'Bearer good-token' } });
    expect(await codeOfAsync(guard.canActivate(ctx))).toBe(ErrorCodes.AUTH_TOKEN_MISSING);
  });

  it('ignores a cookie with a forged signature', async () => {
    const forged = cookieHeaderFor('good-token').replace(/\.[^.;]+$/, '.forged');
    const ctx = contextFor({ headers: { cookie: forged } });
    expect(await codeOfAsync(guard.canActivate(ctx))).toBe(ErrorCodes.AUTH_TOKEN_MISSING);
  });

  it('passes the token on and rejects an invalid one with auth.invalid-token', async () => {
    const ctx = contextFor({ headers: { cookie: cookieHeaderFor('bad-token') } });
    expect(await codeOfAsync(guard.canActivate(ctx))).toBe(ErrorCodes.AUTH_INVALID_TOKEN);
  });

  it('accepts a valid signed cookie and sets request.user', async () => {
    const request: Record<string, unknown> = {
      headers: { cookie: `other=1; ${cookieHeaderFor('good-token')}` },
    };
    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
    expect(request.user).toEqual(claims);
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
