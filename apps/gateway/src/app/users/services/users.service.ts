import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { App, User, Warning } from '@vibe-message/database';
import { ErrorCodes, UserRole, UserStatus } from '@vibe-message/shared-constants';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { Not, Repository } from 'typeorm';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import { EmailService } from '../../email/services/email.service';
import { InternalNotificationService } from '../../system/services/internal-notification.service';
import type {
  CreateWarningRequest,
  LicenseVerification,
  UpdateAppLimitRequest,
  UpdateUserRoleRequest,
  UpdateUserStatusRequest,
  UserResponse,
} from '../types/user.types';
import { toUserResponse } from '../utils/user-serializer.util';

const SUPER_ADMIN_SALT_ROUNDS = 10;

/** User administration, profile changes and enterprise licensing. */
@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Warning)
    private readonly warningRepository: Repository<Warning>,
    @InjectRepository(App)
    private readonly appRepository: Repository<App>,
    private readonly internalNotificationService: InternalNotificationService,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService
  ) {}

  private get isSelfHosted(): boolean {
    return this.configService.get<boolean>('app.isSelfHosted') ?? false;
  }

  private async findUserOrFail(userId: number, message?: string): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw CustomExceptionFactory.create(ErrorCodes.USER_NOT_FOUND, message);
    }
    return user;
  }

  private assertLicensingEnabled(): void {
    if (this.isSelfHosted) {
      throw CustomExceptionFactory.create(ErrorCodes.LICENSE_SELF_HOSTED_DISABLED);
    }
  }

  /** Logs a failed fire-and-forget side effect (notification or email). */
  private logFailure(label: string) {
    return (err: unknown) =>
      this.logger.error(`${label} error: ${err instanceof Error ? err.message : String(err)}`);
  }

  async getAllUsers(statusFilter?: UserStatus): Promise<UserResponse[]> {
    const where = statusFilter ? { status: statusFilter } : {};
    const users = await this.userRepository.find({ where, order: { created_at: 'DESC' } });
    return users.map((u) => toUserResponse(u));
  }

  async updateUserStatus(userId: number, data: UpdateUserStatusRequest): Promise<UserResponse> {
    const user = await this.findUserOrFail(userId, 'User not found or cannot modify super admin');

    user.status = data.status;
    await this.userRepository.save(user);

    if (data.status === UserStatus.APPROVED) {
      this.internalNotificationService
        .notifyUserApproved(userId, user.name)
        .catch(this.logFailure('notifyUserApproved'));
      this.emailService
        .sendAccountApprovedEmail(user.email, { name: user.name })
        .catch(this.logFailure('[Mail] sendAccountApprovedEmail'));
    } else if (data.status === UserStatus.BANNED) {
      this.internalNotificationService
        .notifyUserBanned(userId)
        .catch(this.logFailure('notifyUserBanned'));
      this.emailService
        .sendAccountBannedEmail(user.email, { name: user.name })
        .catch(this.logFailure('[Mail] sendAccountBannedEmail'));
    }

    return toUserResponse(user);
  }

  async updateUserRole(userId: number, data: UpdateUserRoleRequest): Promise<UserResponse> {
    const user = await this.findUserOrFail(userId);

    user.role = data.role;
    if (data.role === UserRole.SUPER_ADMIN) {
      user.app_limit = null;
    }
    await this.userRepository.save(user);

    return toUserResponse(user);
  }

  async updateUserAppLimit(userId: number, data: UpdateAppLimitRequest): Promise<UserResponse> {
    const user = await this.findUserOrFail(userId, 'User not found or cannot modify super admin');

    const prevLimit = user.app_limit;
    user.app_limit = data.appLimit;
    await this.userRepository.save(user);

    this.internalNotificationService
      .notifyUserAppLimitChanged(userId, data.appLimit)
      .catch(this.logFailure('notifyUserAppLimitChanged'));
    this.emailService
      .sendAppLimitUpdatedEmail(user.email, {
        name: user.name,
        oldLimit: prevLimit,
        newLimit: data.appLimit,
      })
      .catch(this.logFailure('[Mail] sendAppLimitUpdatedEmail'));

    return toUserResponse(user);
  }

  async updateUserCronJobLimit(userId: number, limit: number | null): Promise<UserResponse> {
    const user = await this.findUserOrFail(userId, 'User not found or cannot modify');

    user.cron_job_limit = limit;
    await this.userRepository.save(user);

    return toUserResponse(user);
  }

  async createWarning(
    userId: number,
    createdBy: number,
    data: CreateWarningRequest
  ): Promise<Warning> {
    const user = await this.findUserOrFail(userId);

    const warning = this.warningRepository.create({
      user_id: userId,
      message: data.message,
      created_by: createdBy,
    });
    const savedWarning = await this.warningRepository.save(warning);

    this.internalNotificationService
      .notifyUserWarned(userId, data.message, savedWarning.id)
      .catch(this.logFailure('notifyUserWarned'));
    this.emailService
      .sendAccountWarningEmail(user.email, { name: user.name, warningMessage: data.message })
      .catch(this.logFailure('[Mail] sendAccountWarningEmail'));

    return savedWarning;
  }

  async getUserWarnings(userId: number): Promise<Warning[]> {
    return this.warningRepository.find({
      where: { user_id: userId },
      order: { created_at: 'DESC' },
    });
  }

  async updateUserProfile(userId: number, name?: string, email?: string): Promise<UserResponse> {
    if (email) {
      const emailCheck = await this.userRepository.findOne({
        where: { email, id: Not(userId) },
      });
      if (emailCheck) {
        throw CustomExceptionFactory.create(ErrorCodes.USER_EMAIL_IN_USE);
      }
    }

    const user = await this.findUserOrFail(userId);

    if (name) {
      user.name = name;
    }
    if (email) {
      user.email = email;
    }

    if (!name && !email) {
      throw CustomExceptionFactory.create(ErrorCodes.USER_NO_PROFILE_FIELDS);
    }

    await this.userRepository.save(user);
    return toUserResponse(user);
  }

  async updateUserRetentionPermission(
    userId: number,
    canManageRetention: boolean
  ): Promise<UserResponse> {
    const user = await this.findUserOrFail(userId);

    user.can_manage_retention = canManageRetention;
    await this.userRepository.save(user);

    return toUserResponse(user);
  }

  async deleteUserAccount(userId: number): Promise<void> {
    const user = await this.findUserOrFail(userId);

    if (user.role === UserRole.SUPER_ADMIN) {
      throw CustomExceptionFactory.create(ErrorCodes.USER_SUPER_ADMIN_SELF_DELETE);
    }

    await this.userRepository.remove(user);
  }

  async deleteUserBySuperAdmin(
    targetUserId: number,
    superAdminId: number
  ): Promise<{ deletedAppsCount: number }> {
    const superAdmin = await this.userRepository.findOne({ where: { id: superAdminId } });
    if (!superAdmin || superAdmin.role !== UserRole.SUPER_ADMIN) {
      throw CustomExceptionFactory.create(ErrorCodes.USER_DELETE_FORBIDDEN);
    }

    const targetUser = await this.findUserOrFail(targetUserId);
    if (targetUser.role === UserRole.SUPER_ADMIN) {
      throw CustomExceptionFactory.create(ErrorCodes.USER_SUPER_ADMIN_PROTECTED);
    }

    const appsCount = await this.appRepository.count({ where: { user_id: targetUserId } });
    await this.userRepository.remove(targetUser);

    return { deletedAppsCount: appsCount };
  }

  async requestEnterpriseKey(userId: number): Promise<UserResponse> {
    this.assertLicensingEnabled();
    const user = await this.findUserOrFail(userId);

    user.enterprise_key_requested = true;
    await this.userRepository.save(user);

    return toUserResponse(user);
  }

  async generateEnterpriseKey(userId: number): Promise<UserResponse> {
    this.assertLicensingEnabled();
    const user = await this.findUserOrFail(userId);

    user.enterprise_key = this.newEnterpriseKey();
    user.enterprise_key_requested = false;
    await this.userRepository.save(user);

    return toUserResponse(user);
  }

  async shuffleEnterpriseKey(userId: number): Promise<UserResponse> {
    this.assertLicensingEnabled();
    const user = await this.findUserOrFail(userId);

    if (!user.enterprise_key) {
      throw CustomExceptionFactory.create(ErrorCodes.LICENSE_KEY_NOT_ASSIGNED);
    }

    user.enterprise_key = this.newEnterpriseKey();
    await this.userRepository.save(user);

    return toUserResponse(user);
  }

  async revokeEnterpriseKey(userId: number): Promise<UserResponse> {
    this.assertLicensingEnabled();
    const user = await this.findUserOrFail(userId);

    user.enterprise_key = null;
    user.enterprise_key_requested = false;
    await this.userRepository.save(user);

    return toUserResponse(user);
  }

  /** Called by self-hosted instances at boot (GET /user/verify-license). */
  async verifyLicenseKey(licenseKey: string): Promise<LicenseVerification> {
    this.assertLicensingEnabled();
    if (!licenseKey || typeof licenseKey !== 'string' || !licenseKey.trim()) {
      return { valid: false };
    }

    const user = await this.userRepository.findOne({
      where: { enterprise_key: licenseKey.trim() },
    });
    if (!user || user.status !== UserStatus.APPROVED) {
      return { valid: false };
    }

    return { valid: true, ownerName: user.name, ownerEmail: user.email };
  }

  /** Creates the configured super admin on first boot (no-op when one exists). */
  async ensureSuperAdminCreated(): Promise<void> {
    const superAdmin = await this.userRepository.findOne({
      where: { role: UserRole.SUPER_ADMIN },
    });
    if (superAdmin) {
      return;
    }

    const configured = this.configService.get<{
      email?: string;
      password?: string;
      name?: string;
    }>('auth.superAdmin');
    const name = configured?.name || 'Super Admin';
    const email = configured?.email || 'vibemessageadmin@sailorlabs.in';
    const password = configured?.password || 'VibeMessageAdmin@123';
    const password_hash = await bcrypt.hash(password, SUPER_ADMIN_SALT_ROUNDS);

    const newSuperAdmin = this.userRepository.create({
      name,
      email,
      password_hash,
      role: UserRole.SUPER_ADMIN,
      status: UserStatus.APPROVED,
      app_limit: null,
      cron_job_limit: null,
      can_manage_retention: true,
    });

    await this.userRepository.save(newSuperAdmin);
    this.logger.log(`✅ Default Super Admin created: ${email}`);
  }

  private newEnterpriseKey(): string {
    return `vibe_ent_${crypto.randomBytes(24).toString('hex')}`;
  }
}
