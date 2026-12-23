import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from '@vibe-message/database';
import { RedisService } from '@vibe-message/redis';
import { ErrorCodes, UserRole, UserStatus, type JwtPayload } from '@vibe-message/shared-constants';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { Repository } from 'typeorm';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import { EmailService } from '../../email/services/email.service';
import type { UserResponse } from '../../users/types/user.types';
import { toUserResponse } from '../../users/utils/user-serializer.util';
import {
  JWT_EXPIRES_IN,
  RESET_TOKEN_PREFIX,
  RESET_TOKEN_TTL_SECONDS,
  SALT_ROUNDS,
  VERIFICATION_TOKEN_PREFIX,
  VERIFICATION_TOKEN_TTL_SECONDS,
} from '../constants/auth.constants';
import type { AuthResponse, LoginRequest, SignupRequest } from '../types/auth.types';

/** Signup, login (JWT), password reset and email verification. */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly redisService: RedisService,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService
  ) {}

  private get isSelfHosted(): boolean {
    return this.configService.get<boolean>('app.isSelfHosted') ?? false;
  }

  private get frontendUrl(): string {
    return this.configService.get<string>('app.frontendUrl') ?? '';
  }

  private generateToken(user: User): string {
    const payload: JwtPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
    };
    return jwt.sign(payload, this.configService.getOrThrow<string>('auth.jwtSecret'), {
      expiresIn: JWT_EXPIRES_IN,
    });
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

  async signup(data: SignupRequest): Promise<AuthResponse> {
    const { name, email, password } = data;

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

    const token = this.generateToken(user);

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

    return { token, user: toUserResponse(user) };
  }

  async login(data: LoginRequest): Promise<AuthResponse> {
    const { email, password } = data;

    const user = await this.userRepository.findOne({ where: { email } });
    if (!user) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_INVALID_CREDENTIALS);
    }

    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_INVALID_CREDENTIALS);
    }

    return { token: this.generateToken(user), user: toUserResponse(user) };
  }

  async getUserById(userId: number): Promise<UserResponse> {
    return toUserResponse(await this.findUserOrFail(userId));
  }

  async changePassword(userId: number, oldPassword: string, newPassword: string): Promise<void> {
    const user = await this.findUserOrFail(userId);

    const isValid = await bcrypt.compare(oldPassword, user.password_hash);
    if (!isValid) {
      throw CustomExceptionFactory.create(ErrorCodes.AUTH_INVALID_CURRENT_PASSWORD);
    }

    user.password_hash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await this.userRepository.save(user);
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

  async resetPassword(token: string, newPassword: string): Promise<void> {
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
