import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import type { AuthConfig } from '@vibe-message/config';
import { User } from '@vibe-message/database';
import { RedisService } from '@vibe-message/redis';
import { ErrorCodes, UserRole, UserStatus, type JwtPayload } from '@vibe-message/shared-constants';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { Repository } from 'typeorm';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import { CryptoService } from '../../crypto/services/crypto.service';
import { EmailService } from '../../email/services/email.service';
import type { UserResponse } from '../../users/types/user.types';
import { toUserResponse } from '../../users/utils/user-serializer.util';
import {
  AUTH_TOKEN_TYPE,
  REFRESH_ROTATION,
  RESET_TOKEN_PREFIX,
  RESET_TOKEN_TTL_SECONDS,
  SALT_ROUNDS,
  VERIFICATION_TOKEN_PREFIX,
  VERIFICATION_TOKEN_TTL_SECONDS,
} from '../constants/auth.constants';
import type {
  AuthResult,
  LoginRequest,
  RefreshTokenPayload,
  SessionTokens,
  SignupRequest,
} from '../types/auth.types';

import { AuthSessionService } from './auth-session.service';

/**
 * Sign-up, sign-in sessions (short access token + rotating refresh token, both
 * delivered as httpOnly cookies by the controller), password reset and email
 * verification. Passwords arrive RSA-encrypted and are decrypted by CryptoService.
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly redisService: RedisService,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService,
    private readonly cryptoService: CryptoService,
    private readonly sessionService: AuthSessionService
  ) {}

  private get authConfig(): AuthConfig {
    return this.configService.getOrThrow<AuthConfig>('auth');
  }

  private get isSelfHosted(): boolean {
    return this.configService.get<boolean>('app.isSelfHosted') ?? false;
  }

  private get frontendUrl(): string {
    return this.configService.get<string>('app.frontendUrl') ?? '';
  }

  private async findUserOrFail(userId: number): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw CustomExceptionFactory.create(ErrorCodes.USER_NOT_FOUND);
    }
    return user;
  }

  /** Stores a one-time email verification token in Redis and returns the link to it. */
  private async createVerificationUrl(user: User): Promise<string> {
    const verifyToken = crypto.randomBytes(32).toString('hex');
    await this.redisService.client.set(
      `${VERIFICATION_TOKEN_PREFIX}${verifyToken}`,
      String(user.id),
      'EX',
      VERIFICATION_TOKEN_TTL_SECONDS
    );
    return `${this.frontendUrl}/verify-email?token=${verifyToken}`;
  }

  async signup(data: SignupRequest): Promise<AuthResult> {
    const { name, email } = data;
    const password = this.cryptoService.requireNewPassword(data.password);

    const existingUser = await this.userRepository.findOne({ where: { email } });
    if (existingUser) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_EMAIL_ALREADY_EXISTS);
    }

    const password_hash = await bcrypt.hash(password, SALT_ROUNDS);
    const isSelfHosted = this.isSelfHosted;

    const user = this.userRepository.create({
      name,
      email,
      password_hash,
      role: UserRole.ADMIN,
      status: isSelfHosted ? UserStatus.APPROVED : UserStatus.PENDING,
      app_limit: isSelfHosted ? null : 5,
      cron_job_limit: isSelfHosted ? null : 10,
    });
    await this.userRepository.save(user);

    if (!isSelfHosted) {
      const verifyUrl = await this.createVerificationUrl(user);
      try {
        await this.emailService.sendEmailVerificationEmail(user.email, {
          name: user.name,
          verifyUrl,
        });
      } catch (err) {
        this.logger.error('Failed to send email verification email:', err);
      }
    }

    return { user: toUserResponse(user), session: await this.startSession(user, false) };
  }

  async login(data: LoginRequest): Promise<AuthResult> {
    const { email } = data;
    // Unreadable ciphertext is treated like a wrong password.
    const password = this.cryptoService.decryptPassword(data.password);

    const user = await this.userRepository.findOne({ where: { email } });
    if (!user || !password) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_INVALID_CREDENTIALS);
    }

    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_INVALID_CREDENTIALS);
    }

    return {
      user: toUserResponse(user),
      session: await this.startSession(user, data.keepMeSignedIn === true),
    };
  }

  /**
   * Validates an access token and its session. Used by JwtAuthGuard: claims come
   * from the token, and the session must still exist in Redis.
   */
  async validateAccessToken(token: string): Promise<JwtPayload> {
    let payload: JwtPayload;
    try {
      payload = jwt.verify(token, this.authConfig.jwtSecret) as JwtPayload;
    } catch {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_INVALID_TOKEN);
    }
    if (payload.tokenType !== AUTH_TOKEN_TYPE.ACCESS || !payload.sid) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_INVALID_TOKEN);
    }
    if (!(await this.sessionService.exists(payload.sid))) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_SESSION_EXPIRED);
    }
    return payload;
  }

  /**
   * Exchanges a refresh token for a new token pair. Refresh tokens are single
   * use: a rotated token presented again (outside a short grace window for
   * parallel tabs) ends the session. Claims (role, status) are reloaded from
   * the database, so approvals and role changes apply without signing in again.
   */
  async refresh(refreshToken: string | undefined): Promise<SessionTokens> {
    const payload = this.verifyRefreshToken(refreshToken, false);
    if (!refreshToken || !payload) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_SESSION_EXPIRED);
    }

    const user = await this.userRepository.findOne({ where: { id: payload.userId } });
    if (!user) {
      await this.sessionService.revoke(payload.sid, payload.userId);
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_SESSION_EXPIRED);
    }

    // Rotation never extends a session: the new refresh token expires when the
    // first one would have, and keeps its "Keep me signed in" choice.
    const keepMeSignedIn = payload.keepMeSignedIn === true;
    const sessionRemaining = this.secondsUntil(payload.exp);
    const next = this.signRefreshToken(user, payload.sid, keepMeSignedIn, sessionRemaining);
    const rotation = await this.sessionService.rotate(
      payload.sid,
      refreshToken,
      next.token,
      next.expiresIn
    );

    if (rotation === REFRESH_ROTATION.REUSED) {
      await this.sessionService.revoke(payload.sid, user.id);
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_SESSION_EXPIRED);
    }
    if (rotation === REFRESH_ROTATION.MISSING) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_SESSION_EXPIRED);
    }

    const access = this.signAccessToken(user, payload.sid, sessionRemaining);
    if (rotation === REFRESH_ROTATION.GRACE) {
      // Another tab already rotated; the browser holds the new refresh cookie.
      return {
        persistent: keepMeSignedIn,
        accessToken: access.token,
        accessTokenExpiresIn: access.expiresIn,
      };
    }
    return {
      persistent: keepMeSignedIn,
      accessToken: access.token,
      accessTokenExpiresIn: access.expiresIn,
      refreshToken: next.token,
      refreshTokenExpiresIn: next.expiresIn,
    };
  }

  /** Ends the session named by either cookie (expired tokens are fine). Never throws. */
  async logout(accessToken?: string, refreshToken?: string): Promise<void> {
    const access = this.decodeIgnoringExpiry<JwtPayload>(accessToken, this.authConfig.jwtSecret);
    const sid = access?.sid ?? this.verifyRefreshToken(refreshToken, true)?.sid;
    if (sid) {
      await this.sessionService.revoke(sid, access?.userId).catch(() => undefined);
    }
  }

  /** Ends every session of a user, except `keepSid` (the caller's own) when given. */
  async revokeAllSessions(userId: number, keepSid?: string): Promise<void> {
    await this.sessionService.revokeAll(userId, keepSid);
  }

  private async startSession(user: User, keepMeSignedIn: boolean): Promise<SessionTokens> {
    const sid = crypto.randomUUID();
    const refresh = this.signRefreshToken(user, sid, keepMeSignedIn);
    const access = this.signAccessToken(user, sid, refresh.expiresIn);
    await this.sessionService.create(user.id, sid, refresh.token, refresh.expiresIn);
    return {
      persistent: keepMeSignedIn,
      accessToken: access.token,
      accessTokenExpiresIn: access.expiresIn,
      refreshToken: refresh.token,
      refreshTokenExpiresIn: refresh.expiresIn,
    };
  }

  /** Short-lived access token (JWT_ACCESS_EXPIRATION) that never outlives its session. */
  private signAccessToken(
    user: User,
    sid: string,
    sessionRemainingSeconds: number
  ): { token: string; expiresIn: number } {
    const payload: JwtPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
      sid,
      tokenType: AUTH_TOKEN_TYPE.ACCESS,
    };
    const { jwtSecret, accessExpiration } = this.authConfig;
    let token = jwt.sign(payload, jwtSecret, {
      expiresIn: accessExpiration as jwt.SignOptions['expiresIn'],
    });
    if (this.secondsUntilExpiry(token) > sessionRemainingSeconds) {
      token = jwt.sign(payload, jwtSecret, { expiresIn: sessionRemainingSeconds });
    }
    return { token, expiresIn: this.secondsUntilExpiry(token) };
  }

  /** At sign-in the lifetime follows "Keep me signed in"; on rotation it is the time left. */
  private signRefreshToken(
    user: User,
    sid: string,
    keepMeSignedIn: boolean,
    expiresInSeconds?: number
  ): { token: string; expiresIn: number } {
    const config = this.authConfig;
    const lifetime =
      expiresInSeconds ??
      (keepMeSignedIn ? config.refreshExpiration : config.refreshExpirationShortTerm);
    const token = jwt.sign(
      { userId: user.id, sid, tokenType: AUTH_TOKEN_TYPE.REFRESH, keepMeSignedIn },
      config.refreshSecret,
      { expiresIn: lifetime as jwt.SignOptions['expiresIn'], jwtid: crypto.randomUUID() }
    );
    return { token, expiresIn: this.secondsUntilExpiry(token) };
  }

  private verifyRefreshToken(
    token: string | undefined,
    ignoreExpiration: boolean
  ): RefreshTokenPayload | null {
    const payload = this.decodeIgnoringExpiry<RefreshTokenPayload>(
      token,
      this.authConfig.refreshSecret,
      ignoreExpiration
    );
    return payload?.tokenType === AUTH_TOKEN_TYPE.REFRESH && payload.sid ? payload : null;
  }

  private decodeIgnoringExpiry<T>(
    token: string | undefined,
    secret: string,
    ignoreExpiration = true
  ): T | null {
    if (!token) {
      return null;
    }
    try {
      return jwt.verify(token, secret, { ignoreExpiration }) as T;
    } catch {
      return null;
    }
  }

  private secondsUntilExpiry(token: string): number {
    const { exp } = jwt.decode(token) as { exp: number };
    return this.secondsUntil(exp);
  }

  private secondsUntil(exp: number): number {
    return Math.max(exp - Math.floor(Date.now() / 1000), 1);
  }

  async getUserById(userId: number): Promise<UserResponse> {
    return toUserResponse(await this.findUserOrFail(userId));
  }

  /** Both passwords arrive encrypted. Every other session of the user is signed out. */
  async changePassword(
    userId: number,
    encryptedOldPassword: string,
    encryptedNewPassword: string,
    currentSid?: string
  ): Promise<void> {
    const user = await this.findUserOrFail(userId);
    const oldPassword = this.cryptoService.requirePassword(encryptedOldPassword);
    const newPassword = this.cryptoService.requireNewPassword(encryptedNewPassword);

    const isValid = await bcrypt.compare(oldPassword, user.password_hash);
    if (!isValid) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_INVALID_CURRENT_PASSWORD);
    }

    user.password_hash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await this.userRepository.save(user);
    await this.sessionService.revokeAll(user.id, currentSid);
  }

  /** Always resolves, whether or not the email exists, to prevent enumeration. */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.userRepository.findOne({ where: { email } });
    if (!user) {
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    await this.redisService.client.set(
      `${RESET_TOKEN_PREFIX}${token}`,
      String(user.id),
      'EX',
      RESET_TOKEN_TTL_SECONDS
    );

    try {
      await this.emailService.sendPasswordResetEmail(user.email, {
        name: user.name,
        resetUrl: `${this.frontendUrl}/reset-password?token=${token}`,
      });
    } catch (err) {
      // Don't leak errors, just log
      this.logger.error('Failed to send password reset email:', err);
    }
  }

  /** The new password arrives encrypted. Every session of the user is signed out. */
  async resetPassword(token: string, encryptedNewPassword: string): Promise<void> {
    const newPassword = this.cryptoService.requireNewPassword(encryptedNewPassword);
    const redisKey = `${RESET_TOKEN_PREFIX}${token}`;
    const userIdStr = await this.redisService.client.get(redisKey);
    if (!userIdStr) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_INVALID_RESET_TOKEN);
    }

    const user = await this.findUserOrFail(parseInt(userIdStr, 10));
    user.password_hash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await this.userRepository.save(user);

    // Invalidate the token immediately after use
    await this.redisService.client.del(redisKey);
    await this.sessionService.revokeAll(user.id);
  }

  async verifyEmail(token: string): Promise<UserResponse> {
    const redisKey = `${VERIFICATION_TOKEN_PREFIX}${token}`;
    const userIdStr = await this.redisService.client.get(redisKey);
    if (!userIdStr) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_INVALID_VERIFICATION_TOKEN);
    }

    const user = await this.findUserOrFail(parseInt(userIdStr, 10));

    // A verified email approves a PENDING account only (never un-bans a BANNED user).
    if (user.status === UserStatus.PENDING) {
      user.status = UserStatus.APPROVED;
      await this.userRepository.save(user);
    }

    await this.redisService.client.del(redisKey);

    return toUserResponse(user);
  }

  async resendVerificationEmail(email: string): Promise<void> {
    const user = await this.userRepository.findOne({ where: { email } });
    if (!user) {
      throw CustomExceptionFactory.create(ErrorCodes.USER_NOT_FOUND);
    }
    if (user.status !== UserStatus.PENDING) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_ALREADY_VERIFIED);
    }

    const verifyUrl = await this.createVerificationUrl(user);
    try {
      await this.emailService.sendEmailVerificationEmail(user.email, {
        name: user.name,
        verifyUrl,
      });
    } catch (err) {
      this.logger.error('Failed to send email verification email:', err);
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_VERIFICATION_EMAIL_FAILED);
    }
  }
}
