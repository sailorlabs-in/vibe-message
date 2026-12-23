import { Injectable } from '@nestjs/common';
import { RedisService } from '@vibe-message/redis';
import { createHash } from 'crypto';

import {
  REFRESH_REUSE_GRACE_MS,
  ROTATE_REFRESH_SCRIPT,
  SESSION_KEY_PREFIX,
  USER_SESSIONS_KEY_PREFIX,
} from '../constants/auth.constants';
import type { RefreshRotation } from '../types/auth.types';

/**
 * Sign-in sessions in Redis. A session stores the hash of its current refresh
 * token; access tokens are only accepted while their session exists, so logout
 * and revocation take effect immediately.
 */
@Injectable()
export class AuthSessionService {
  constructor(private readonly redisService: RedisService) {}

  private get client() {
    return this.redisService.client;
  }

  async create(
    userId: number,
    sid: string,
    refreshToken: string,
    ttlSeconds: number
  ): Promise<void> {
    const userKey = this.userKey(userId);
    await this.client
      .multi()
      .hset(this.sessionKey(sid), {
        userId: String(userId),
        current: this.hash(refreshToken),
        rotatedAt: '0',
      })
      .expire(this.sessionKey(sid), ttlSeconds)
      .sadd(userKey, sid)
      .expire(userKey, ttlSeconds, 'GT')
      .expire(userKey, ttlSeconds, 'NX')
      .exec();
  }

  async rotate(
    sid: string,
    presentedToken: string,
    nextToken: string,
    ttlSeconds: number
  ): Promise<RefreshRotation> {
    const result = await this.client.eval(
      ROTATE_REFRESH_SCRIPT,
      1,
      this.sessionKey(sid),
      this.hash(presentedToken),
      this.hash(nextToken),
      String(Date.now()),
      String(REFRESH_REUSE_GRACE_MS),
      String(ttlSeconds)
    );
    return result as RefreshRotation;
  }

  async exists(sid: string): Promise<boolean> {
    return (await this.client.exists(this.sessionKey(sid))) === 1;
  }

  async revoke(sid: string, userId?: number): Promise<void> {
    const owner = userId ?? Number(await this.client.hget(this.sessionKey(sid), 'userId'));
    await this.client.del(this.sessionKey(sid));
    if (owner) {
      await this.client.srem(this.userKey(owner), sid);
    }
  }

  /** Ends every session of a user, except `keepSid` when given. */
  async revokeAll(userId: number, keepSid?: string): Promise<void> {
    const sids = await this.client.smembers(this.userKey(userId));
    const ended = sids.filter((sid) => sid !== keepSid);
    if (ended.length) {
      await this.client.del(...ended.map((sid) => this.sessionKey(sid)));
      await this.client.srem(this.userKey(userId), ...ended);
    }
  }

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private sessionKey(sid: string): string {
    return `${SESSION_KEY_PREFIX}${sid}`;
  }

  private userKey(userId: number): string {
    return `${USER_SESSIONS_KEY_PREFIX}${userId}`;
  }
}
