import type { JwtPayload } from '@vibe-message/shared-constants';
import type { Request } from 'express';

import type { UserResponse } from '../../users/types/user.types';
import type { AUTH_TOKEN_TYPE, REFRESH_ROTATION } from '../constants/auth.constants';

/** A request that went through JwtAuthGuard. */
export interface AuthenticatedRequest extends Request {
  user: JwtPayload;
}

export type AuthTokenType = (typeof AUTH_TOKEN_TYPE)[keyof typeof AUTH_TOKEN_TYPE];

export type RefreshRotation = (typeof REFRESH_ROTATION)[keyof typeof REFRESH_ROTATION];

/** Claims of the refresh token (cookie `vm_rt`). */
export interface RefreshTokenPayload {
  userId: number;
  sid: string;
  tokenType: AuthTokenType;
  /** The "Keep me signed in" choice made at sign-in. */
  keepMeSignedIn?: boolean;
  exp: number;
}

/** Passwords arrive RSA-OAEP encrypted (base64). */
export interface SignupRequest {
  name: string;
  email: string;
  password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  keepMeSignedIn?: boolean;
}

export interface SessionTokens {
  /** "Keep me signed in": cookies get an expiry and survive a browser restart. */
  persistent: boolean;
  accessToken: string;
  accessTokenExpiresIn: number;
  /** Absent when another tab already rotated the refresh token (grace window). */
  refreshToken?: string;
  refreshTokenExpiresIn?: number;
}

/** A completed sign-in: the user for the body, the tokens for the cookies. */
export interface AuthResult {
  user: UserResponse;
  session: SessionTokens;
}
