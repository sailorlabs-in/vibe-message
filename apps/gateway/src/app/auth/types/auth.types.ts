import type { JwtPayload } from '@vibe-message/shared-constants';
import type { Request } from 'express';

import type { UserResponse } from '../../users/types/user.types';

/** A request that went through JwtAuthGuard. */
export interface AuthenticatedRequest extends Request {
  user: JwtPayload;
}

export interface SignupRequest {
  name: string;
  email: string;
  password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  user: UserResponse;
}
