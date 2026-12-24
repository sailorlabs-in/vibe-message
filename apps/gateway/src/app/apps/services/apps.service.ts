import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { generateAppId, generateSecretKey } from '@vibe-message/common';
import { App, AppMember, User } from '@vibe-message/database';
import { RedisService } from '@vibe-message/redis';
import {
  ErrorCodes,
  NotificationLogStatus,
  SdkLimits,
  UserRole,
  UserStatus,
} from '@vibe-message/shared-constants';
import { Brackets, DataSource, Repository } from 'typeorm';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import { EmailService } from '../../email/services/email.service';
import {
  INTERNAL_APP_DESCRIPTION,
  INTERNAL_APP_NAME,
} from '../../system/constants/system.constants';
import type {
  AppAccessRole,
  AppMemberResponse,
  AppWithStats,
  CreateAppRequest,
  ShareRole,
  UpdateAppRequest,
} from '../types/app.types';

const APP_CACHE_TTL_MS = 3_600_000; // 1 hour

/** Delivery settings of an app (SDK 1.2), editable through PATCH /apps/:id. */
export interface AppDeliverySettingsUpdate {
  /** 'HH:MM' (24 h) or null; set together with `quiet_hours_end`. */
  quiet_hours_start?: string | null;
  quiet_hours_end?: string | null;
  /** 1..SdkLimits.MAX_FREQUENCY_CAP_PER_DAY or null (no cap). */
  frequency_cap_per_day?: number | null;
}

/** Log counts of one notification: per current log status, plus engagement. */
export interface NotificationListStats {
  total: number;
  pending: number;
  sent: number;
  delivered: number;
  failed: number;
  skipped: number;
  clicked: number;
  dismissed: number;
}

const EMPTY_STATS: NotificationListStats = {
  total: 0,
  pending: 0,
  sent: 0,
  delivered: 0,
  failed: 0,
  skipped: 0,
  clicked: 0,
  dismissed: 0,
};

const invalidSetting = (message: string) =>
  CustomExceptionFactory.create(ErrorCodes.VALIDATION_ERROR, message);

/** Normalises one quiet-hours value: undefined = unchanged, '' or null = off. */
function parseTimeOfDay(field: string, value: unknown): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string' || !SdkLimits.TIME_OF_DAY_PATTERN.test(value)) {
    throw invalidSetting(`${field} must be a time of day as HH:MM (24 h) or null`);
  }
  return value;
}

/** Applies validated delivery settings to the app entity (mutates it). */
function applyDeliverySettings(app: App, data: AppDeliverySettingsUpdate): void {
  const start = parseTimeOfDay('quiet_hours_start', data.quiet_hours_start);
  const end = parseTimeOfDay('quiet_hours_end', data.quiet_hours_end);

  if (start !== undefined || end !== undefined) {
    const nextStart = start !== undefined ? start : app.quiet_hours_start;
    const nextEnd = end !== undefined ? end : app.quiet_hours_end;
    if ((nextStart === null) !== (nextEnd === null)) {
      throw invalidSetting(
        'quiet_hours_start and quiet_hours_end must both be set or both be null'
      );
    }
    if (nextStart !== null && nextStart === nextEnd) {
      throw invalidSetting('quiet_hours_start and quiet_hours_end must be different');
    }
    app.quiet_hours_start = nextStart;
    app.quiet_hours_end = nextEnd;
  }

  const cap = data.frequency_cap_per_day;
  if (cap !== undefined) {
    if (
      cap !== null &&
      (typeof cap !== 'number' ||
        !Number.isInteger(cap) ||
        cap < 1 ||
        cap > SdkLimits.MAX_FREQUENCY_CAP_PER_DAY)
    ) {
      throw invalidSetting(
        `frequency_cap_per_day must be an integer from 1 to ${SdkLimits.MAX_FREQUENCY_CAP_PER_DAY} or null`
      );
    }
    app.frequency_cap_per_day = cap;
  }
}

/** App CRUD, sharing (members) and credential checks for the public APIs. */
@Injectable()
export class AppsService {
  private readonly logger = new Logger(AppsService.name);

  constructor(
    @InjectRepository(App)
    private readonly appRepository: Repository<App>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(AppMember)
    private readonly appMemberRepository: Repository<AppMember>,
    private readonly redisService: RedisService,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService,
    @InjectDataSource()
    private readonly dataSource: DataSource
  ) {}

  private getCacheKey(publicAppId: string): string {
    return `vibe:app:public_id:${publicAppId}`;
  }

  private async invalidateCache(publicAppId: string): Promise<void> {
    try {
      await this.redisService.client.del(this.getCacheKey(publicAppId));
    } catch (err) {
      this.logger.error('Redis delete cache error:', err);
    }
  }

  private requireOwner(currentUserRole: AppAccessRole, message: string): void {
    if (currentUserRole !== 'superadmin' && currentUserRole !== 'owner') {
      throw CustomExceptionFactory.create(ErrorCodes.APP_PERMISSION_DENIED, message);
    }
  }

  private isInternalApp(app: App): boolean {
    const adminAppId = this.configService.get<string>('adminApp.appId');
    if (adminAppId && app.public_app_id === adminAppId) {
      return true;
    }
    return app.name === INTERNAL_APP_NAME && app.description === INTERNAL_APP_DESCRIPTION;
  }

  async getUserApps(userId: number, role: UserRole, targetUserId?: number): Promise<App[]> {
    const filterId = role === UserRole.SUPER_ADMIN && targetUserId ? targetUserId : userId;

    const apps = await this.appRepository
      .createQueryBuilder('a')
      .leftJoin('app_members', 'am', 'am.app_id = a.id')
      .where('a.user_id = :filterId', { filterId })
      .orWhere('am.user_id = :filterId', { filterId })
      .orderBy('a.created_at', 'DESC')
      .getMany();

    // Only the app owner (or a super admin) may see the secret key.
    if (role === UserRole.SUPER_ADMIN) {
      return apps;
    }
    return apps.map((app) => (app.user_id === userId ? app : { ...app, secret_key: '' }));
  }

  async getAppById(publicAppId: string, userId: number, role: UserRole): Promise<AppWithStats> {
    const queryBuilder = this.appRepository
      .createQueryBuilder('a')
      .leftJoin('a.devices', 'dt', 'dt.is_active = true')
      .leftJoin('a.notifications', 'n')
      .leftJoin('app_members', 'am', 'am.app_id = a.id')
      .select([
        'a.*',
        'COUNT(DISTINCT dt.id) as device_count',
        'COUNT(DISTINCT n.id) as notification_count',
      ])
      .where('a.public_app_id = :publicAppId', { publicAppId });

    if (role !== UserRole.SUPER_ADMIN) {
      queryBuilder.andWhere(
        new Brackets((qb) => {
          qb.where('a.user_id = :userId', { userId }).orWhere('am.user_id = :userId', { userId });
        })
      );
    }

    queryBuilder.groupBy('a.id');

    const result = await queryBuilder.getRawOne();
    if (!result) {
      throw CustomExceptionFactory.create(ErrorCodes.APP_NOT_FOUND);
    }

    // Map the raw row to the entity shape (strip a_ prefixes such as a_id -> id)
    const app = new App();
    Object.assign(app, result);
    for (const key in result) {
      if (key.startsWith('a_')) {
        (app as unknown as Record<string, unknown>)[key.replace('a_', '')] = result[key];
      }
    }

    let currentUserRole: AppAccessRole = 'viewer';
    if (role === UserRole.SUPER_ADMIN) {
      currentUserRole = 'superadmin';
    } else if (app.user_id === userId) {
      currentUserRole = 'owner';
    } else {
      const member = await this.appMemberRepository.findOne({
        where: { app_id: app.id, user_id: userId },
      });
      if (member) {
        currentUserRole = member.role;
      }
    }

    const safeApp =
      currentUserRole === 'owner' || currentUserRole === 'superadmin'
        ? app
        : { ...app, secret_key: '' };

    return {
      ...(safeApp as unknown as AppWithStats),
      device_count: parseInt(result.device_count || '0', 10),
      notification_count: parseInt(result.notification_count || '0', 10),
      currentUserRole,
    };
  }

  async createApp(userId: number, data: CreateAppRequest): Promise<App> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw CustomExceptionFactory.create(ErrorCodes.USER_NOT_FOUND);
    }

    if (user.status !== UserStatus.APPROVED && user.role !== UserRole.SUPER_ADMIN) {
      throw CustomExceptionFactory.create(
        ErrorCodes.AUTH_ACCOUNT_NOT_APPROVED,
        'Your account must be approved to create apps'
      );
    }

    const isSelfHosted = this.configService.get<boolean>('app.isSelfHosted') ?? false;
    if (user.app_limit !== null && !isSelfHosted) {
      const currentCount = await this.appRepository.count({ where: { user_id: userId } });
      if (currentCount >= user.app_limit) {
        throw CustomExceptionFactory.create(
          ErrorCodes.APP_LIMIT_REACHED,
          `You have reached your app limit of ${user.app_limit}`
        );
      }
    }

    const app = this.appRepository.create({
      user_id: userId,
      name: data.name,
      description: data.description || null,
      public_app_id: generateAppId(),
      public_key: generateSecretKey(),
      secret_key: generateSecretKey(),
    });

    return this.appRepository.save(app);
  }

  private async checkAppAccessAndRole(
    publicAppId: string,
    userId: number,
    role: UserRole
  ): Promise<{ app: App; currentUserRole: AppAccessRole }> {
    const app = await this.appRepository.findOne({ where: { public_app_id: publicAppId } });
    if (!app) {
      throw CustomExceptionFactory.create(ErrorCodes.APP_NOT_FOUND);
    }

    if (role === UserRole.SUPER_ADMIN) {
      return { app, currentUserRole: 'superadmin' };
    }
    if (app.user_id === userId) {
      return { app, currentUserRole: 'owner' };
    }

    const member = await this.appMemberRepository.findOne({
      where: { app_id: app.id, user_id: userId },
    });
    if (!member) {
      throw CustomExceptionFactory.create(ErrorCodes.APP_NOT_FOUND);
    }

    return { app, currentUserRole: member.role };
  }

  async updateApp(
    publicAppId: string,
    userId: number,
    role: UserRole,
    data: UpdateAppRequest & AppDeliverySettingsUpdate
  ): Promise<App> {
    const { app, currentUserRole } = await this.checkAppAccessAndRole(publicAppId, userId, role);

    if (this.isInternalApp(app)) {
      throw CustomExceptionFactory.create(ErrorCodes.APP_INTERNAL_PROTECTED);
    }
    if (currentUserRole === 'viewer') {
      throw CustomExceptionFactory.create(ErrorCodes.APP_PERMISSION_DENIED);
    }

    if (data.retention_days !== undefined && currentUserRole !== 'superadmin') {
      const user = await this.userRepository.findOne({ where: { id: userId } });
      if (!user?.can_manage_retention) {
        throw CustomExceptionFactory.create(
          ErrorCodes.APP_PERMISSION_DENIED,
          'You do not have permission to change the auto-delete retention period.'
        );
      }
    }

    if (data.name !== undefined) {
      app.name = data.name;
    }
    if (data.description !== undefined) {
      app.description = data.description;
    }
    if (data.is_active !== undefined) {
      app.is_active = data.is_active;
    }
    if (data.retention_days !== undefined) {
      app.retention_days = data.retention_days;
    }
    applyDeliverySettings(app, data);

    const saved = await this.appRepository.save(app);
    await this.invalidateCache(publicAppId);
    return saved;
  }

  /**
   * Log counts of each given notification, from one grouped query over
   * notification_logs. Ids without logs get zero counts.
   */
  async getNotificationStats(
    notificationIds: number[]
  ): Promise<Map<number, NotificationListStats>> {
    const stats = new Map<number, NotificationListStats>();
    if (notificationIds.length === 0) {
      return stats;
    }

    const countStatus = (status: string, alias: string) =>
      `COUNT(*) FILTER (WHERE l.status = '${status}') AS "${alias}"`;
    const rows: Array<Record<string, string | number>> = await this.dataSource
      .createQueryBuilder()
      .select('l.notification_id', 'notification_id')
      .addSelect('COUNT(*)', 'total')
      .addSelect(countStatus(NotificationLogStatus.PENDING, 'pending'))
      .addSelect(countStatus(NotificationLogStatus.SENT, 'sent'))
      .addSelect(countStatus(NotificationLogStatus.DELIVERED, 'delivered'))
      .addSelect(countStatus(NotificationLogStatus.FAILED, 'failed'))
      .addSelect(countStatus(NotificationLogStatus.SKIPPED, 'skipped'))
      .addSelect('COUNT(l.clicked_at)', 'clicked')
      .addSelect('COUNT(l.dismissed_at)', 'dismissed')
      .from('notification_logs', 'l')
      .where('l.notification_id IN (:...ids)', { ids: notificationIds })
      .groupBy('l.notification_id')
      .getRawMany();

    for (const row of rows) {
      const entry = { ...EMPTY_STATS };
      for (const key of Object.keys(EMPTY_STATS) as (keyof NotificationListStats)[]) {
        entry[key] = Number(row[key] ?? 0);
      }
      stats.set(Number(row['notification_id']), entry);
    }
    for (const id of notificationIds) {
      if (!stats.has(id)) {
        stats.set(id, { ...EMPTY_STATS });
      }
    }
    return stats;
  }

  async rotateAppSecret(publicAppId: string, userId: number, role: UserRole): Promise<App> {
    const { app, currentUserRole } = await this.checkAppAccessAndRole(publicAppId, userId, role);

    if (this.isInternalApp(app)) {
      throw CustomExceptionFactory.create(
        ErrorCodes.APP_INTERNAL_PROTECTED,
        'The internal notifications app credentials cannot be rotated.'
      );
    }
    this.requireOwner(currentUserRole, 'Only the owner can rotate the secret key');

    app.secret_key = generateSecretKey();
    const saved = await this.appRepository.save(app);
    await this.invalidateCache(publicAppId);
    return saved;
  }

  async deleteApp(publicAppId: string, userId: number, role: UserRole): Promise<void> {
    const { app, currentUserRole } = await this.checkAppAccessAndRole(publicAppId, userId, role);

    if (this.isInternalApp(app)) {
      throw CustomExceptionFactory.create(
        ErrorCodes.APP_INTERNAL_PROTECTED,
        'The internal notifications app cannot be deleted.'
      );
    }
    this.requireOwner(currentUserRole, 'Only the owner can delete this app');

    await this.appRepository.remove(app);
    await this.invalidateCache(publicAppId);
  }

  async getAppMembers(
    publicAppId: string,
    userId: number,
    role: UserRole
  ): Promise<AppMemberResponse[]> {
    const { app } = await this.checkAppAccessAndRole(publicAppId, userId, role);

    const owner = await this.userRepository.findOne({ where: { id: app.user_id } });
    const dbMembers = await this.appMemberRepository.find({
      where: { app_id: app.id },
      relations: ['user'],
    });

    const membersList: AppMemberResponse[] = [];
    if (owner) {
      membersList.push({
        id: owner.id,
        name: owner.name,
        email: owner.email,
        role: 'owner',
        joined_at: app.created_at,
      });
    }

    for (const m of dbMembers) {
      if (m.user) {
        membersList.push({
          id: m.user.id,
          name: m.user.name,
          email: m.user.email,
          role: m.role,
          joined_at: m.created_at,
        });
      }
    }

    return membersList;
  }

  async shareApp(
    publicAppId: string,
    userId: number,
    role: UserRole,
    email: string,
    shareRole: ShareRole
  ): Promise<AppMemberResponse> {
    const { app, currentUserRole } = await this.checkAppAccessAndRole(publicAppId, userId, role);
    this.requireOwner(currentUserRole, 'Only the owner can share this app');

    const targetUser = await this.userRepository.findOne({ where: { email } });
    if (!targetUser) {
      throw CustomExceptionFactory.create(
        ErrorCodes.USER_NOT_FOUND,
        'User with this email not found'
      );
    }
    if (targetUser.id === app.user_id) {
      throw CustomExceptionFactory.create(ErrorCodes.APP_MEMBER_ALREADY_OWNER);
    }

    const existingMember = await this.appMemberRepository.findOne({
      where: { app_id: app.id, user_id: targetUser.id },
    });
    if (existingMember) {
      throw CustomExceptionFactory.create(ErrorCodes.APP_MEMBER_ALREADY_EXISTS);
    }

    const newMember = this.appMemberRepository.create({
      app_id: app.id,
      user_id: targetUser.id,
      role: shareRole,
    });
    await this.appMemberRepository.save(newMember);

    // Fire-and-forget: notify the new member by email
    const ownerName =
      (await this.userRepository.findOne({ where: { id: userId } }))?.name ?? 'App Owner';
    this.emailService
      .sendAppSharedAccessEmail(targetUser.email, {
        name: targetUser.name,
        appName: app.name,
        role: shareRole,
        ownerName,
        isUpdate: false,
      })
      .catch((err: unknown) => this.logger.error('[Mail] sendAppSharedAccessEmail error:', err));

    return {
      id: targetUser.id,
      name: targetUser.name,
      email: targetUser.email,
      role: shareRole,
      joined_at: newMember.created_at || new Date(),
    };
  }

  async updateAppMemberRole(
    publicAppId: string,
    userId: number,
    role: UserRole,
    memberUserId: number,
    shareRole: ShareRole
  ): Promise<{ success: boolean }> {
    const { app, currentUserRole } = await this.checkAppAccessAndRole(publicAppId, userId, role);
    this.requireOwner(currentUserRole, 'Only the owner can manage members');

    const member = await this.appMemberRepository.findOne({
      where: { app_id: app.id, user_id: memberUserId },
    });
    if (!member) {
      throw CustomExceptionFactory.create(ErrorCodes.APP_MEMBER_NOT_FOUND);
    }

    member.role = shareRole;
    await this.appMemberRepository.save(member);

    // Fire-and-forget: notify the member about their updated role
    const memberUser = await this.userRepository.findOne({ where: { id: memberUserId } });
    if (memberUser) {
      const ownerUser = await this.userRepository.findOne({ where: { id: userId } });
      this.emailService
        .sendAppSharedAccessEmail(memberUser.email, {
          name: memberUser.name,
          appName: app.name,
          role: shareRole,
          ownerName: ownerUser?.name ?? 'App Owner',
          isUpdate: true,
        })
        .catch((err: unknown) =>
          this.logger.error('[Mail] sendAppSharedAccessEmail (update) error:', err)
        );
    }

    return { success: true };
  }

  async removeAppMember(
    publicAppId: string,
    userId: number,
    role: UserRole,
    memberUserId: number
  ): Promise<{ success: boolean }> {
    const { app, currentUserRole } = await this.checkAppAccessAndRole(publicAppId, userId, role);
    this.requireOwner(currentUserRole, 'Only the owner can manage members');

    const member = await this.appMemberRepository.findOne({
      where: { app_id: app.id, user_id: memberUserId },
    });
    if (!member) {
      throw CustomExceptionFactory.create(ErrorCodes.APP_MEMBER_NOT_FOUND);
    }

    await this.appMemberRepository.remove(member);
    return { success: true };
  }

  /** Active app by public id, cached in Redis for an hour. */
  async getAppByPublicId(publicAppId: string): Promise<App | null> {
    const cacheKey = this.getCacheKey(publicAppId);

    try {
      const cached = await this.redisService.client.get(cacheKey);
      if (cached) {
        const app = new App();
        Object.assign(app, JSON.parse(cached));
        return app;
      }
    } catch (err) {
      this.logger.error('Redis read error:', err);
    }

    const app = await this.appRepository.findOne({
      where: { public_app_id: publicAppId, is_active: true },
    });

    if (app) {
      try {
        await this.redisService.client.set(cacheKey, JSON.stringify(app), 'PX', APP_CACHE_TTL_MS);
      } catch (err) {
        this.logger.error('Redis write error:', err);
      }
    }

    return app;
  }

  /** Server-side credentials (public app id + secret key). */
  async validateAppCredentials(publicAppId: string, secretKey: string): Promise<App> {
    const app = await this.getAppByPublicId(publicAppId);
    if (!app || app.secret_key !== secretKey) {
      throw CustomExceptionFactory.create(ErrorCodes.APP_INVALID_CREDENTIALS);
    }
    if (!app.is_active) {
      throw CustomExceptionFactory.create(ErrorCodes.APP_INACTIVE);
    }
    return app;
  }

  /** Browser SDK credentials (public app id + public key). */
  async validateSdkCredentials(publicAppId: string, publicKey: string): Promise<App> {
    const app = await this.getAppByPublicId(publicAppId);
    if (!app || app.public_key !== publicKey) {
      throw CustomExceptionFactory.create(ErrorCodes.APP_INVALID_SDK_CREDENTIALS);
    }
    if (!app.is_active) {
      throw CustomExceptionFactory.create(ErrorCodes.APP_INACTIVE);
    }
    return app;
  }
}
