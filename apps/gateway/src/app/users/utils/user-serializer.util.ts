import type { User } from '@vibe-message/database';

import type { UserResponse } from '../types/user.types';

/** User columns that must never reach a client (also redacted by ResponseInterceptor). */
export const SECRET_USER_FIELDS = ['password_hash'] as const;

/** Strips the secret columns from a user entity. */
export function toUserResponse(user: User): UserResponse {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { password_hash, ...userResponse } = user as User & Record<string, unknown>;
  return userResponse as unknown as UserResponse;
}
