import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthConfig } from '@vibe-message/config';
import { createHmac, timingSafeEqual } from 'crypto';
import type { CookieOptions, Request, Response } from 'express';

import {
  AUTH_COOKIES,
  AUTH_REFRESH_COOKIE_PATH,
  SIGNED_COOKIE_PREFIX,
} from '../constants/auth.constants';
import type { SessionTokens } from '../types/auth.types';

/**
 * Sets, reads and clears the signed httpOnly auth cookies. Tokens never reach
 * browser JavaScript and are never returned in JSON bodies.
 *
 * Both cookies: HttpOnly, signed (HMAC-SHA256 with COOKIE_SECRET), Priority=High,
 * Secure from COOKIE_SECURE, SameSite from COOKIE_SAME_SITE (default Lax),
 * Domain from COOKIE_DOMAIN (default host-only).
 * - access (vm_at): Path=/, lives as long as the access token.
 * - refresh (vm_rt): Path=/api/auth, lives as long as the session.
 * With "Keep me signed in" the cookies get Max-Age/Expires; otherwise they are
 * browser-session cookies (the tokens still expire server-side).
 */
@Injectable()
export class AuthCookieService {
  private readonly commonOptions: CookieOptions;
  private readonly secret: string;

  constructor(configService: ConfigService) {
    const config = configService.getOrThrow<AuthConfig>('auth');
    this.secret = config.cookieSecret;
    this.commonOptions = {
      httpOnly: true,
      secure: config.cookieSecure,
      sameSite: config.cookieSameSite,
      priority: 'high',
      ...(config.cookieDomain ? { domain: config.cookieDomain } : {}),
    };
  }

  setSessionCookies(res: Response, tokens: SessionTokens): void {
    res.cookie(
      AUTH_COOKIES.ACCESS_TOKEN,
      this.sign(tokens.accessToken),
      this.buildOptions('/', tokens.accessTokenExpiresIn, tokens.persistent)
    );
    if (tokens.refreshToken && tokens.refreshTokenExpiresIn) {
      res.cookie(
        AUTH_COOKIES.REFRESH_TOKEN,
        this.sign(tokens.refreshToken),
        this.buildOptions(AUTH_REFRESH_COOKIE_PATH, tokens.refreshTokenExpiresIn, tokens.persistent)
      );
    }
  }

  clearSessionCookies(res: Response): void {
    res.clearCookie(AUTH_COOKIES.ACCESS_TOKEN, { ...this.commonOptions, path: '/' });
    res.clearCookie(AUTH_COOKIES.REFRESH_TOKEN, {
      ...this.commonOptions,
      path: AUTH_REFRESH_COOKIE_PATH,
    });
  }

  getAccessToken(req: Request): string | undefined {
    return this.readFromHeader(req.headers?.cookie, AUTH_COOKIES.ACCESS_TOKEN);
  }

  getRefreshToken(req: Request): string | undefined {
    return this.readFromHeader(req.headers?.cookie, AUTH_COOKIES.REFRESH_TOKEN);
  }

  private buildOptions(path: string, maxAgeSeconds: number, persistent: boolean): CookieOptions {
    if (!persistent) {
      return { ...this.commonOptions, path };
    }
    const maxAge = maxAgeSeconds * 1000;
    return { ...this.commonOptions, path, maxAge, expires: new Date(Date.now() + maxAge) };
  }

  /** Same format as cookie-parser / cookie-signature: "s:<value>.<hmac>". */
  private sign(value: string): string {
    return `${SIGNED_COOKIE_PREFIX}${value}.${this.signature(value)}`;
  }

  private signature(value: string): string {
    return createHmac('sha256', this.secret).update(value).digest('base64').replace(/=+$/, '');
  }

  private unsign(signed: string): string | undefined {
    if (!signed.startsWith(SIGNED_COOKIE_PREFIX)) {
      return undefined;
    }
    const body = signed.slice(SIGNED_COOKIE_PREFIX.length);
    const dot = body.lastIndexOf('.');
    if (dot <= 0) {
      return undefined;
    }
    const value = body.slice(0, dot);
    const given = Buffer.from(body.slice(dot + 1));
    const expected = Buffer.from(this.signature(value));
    return given.length === expected.length && timingSafeEqual(given, expected) ? value : undefined;
  }

  private readFromHeader(header: unknown, name: string): string | undefined {
    if (typeof header !== 'string') {
      return undefined;
    }
    for (const part of header.split(';')) {
      const eq = part.indexOf('=');
      if (eq <= 0 || part.slice(0, eq).trim() !== name) {
        continue;
      }
      const value = this.unsign(this.decode(part.slice(eq + 1).trim()));
      if (value) {
        return value;
      }
    }
    return undefined;
  }

  private decode(value: string): string {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
}
