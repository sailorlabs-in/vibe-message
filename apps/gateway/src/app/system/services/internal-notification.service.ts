import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { decryptNotificationPayload } from '@vibe-message/common';
import { App, Notification, User } from '@vibe-message/database';
import { UserRole, UserStatus } from '@vibe-message/shared-constants';
import { WebPushService } from '@vibe-message/web-push';
import { Repository } from 'typeorm';
import {
  initServerClient,
  type NotificationData,
  type NotificationServerClient,
  type SendOptions,
} from 'vibe-message';

import {
  INTERNAL_APP_DESCRIPTION,
  INTERNAL_APP_ICON,
  INTERNAL_APP_NAME,
} from '../constants/system.constants';

/** Click target, grouping and delivery options of a dashboard alert. */
type AlertOptions = Pick<NotificationData, 'click_action' | 'tag' | 'renotify' | 'actions'> &
  Pick<SendOptions, 'ttl' | 'urgency' | 'collapseKey'>;

/** Approved / suspended alerts replace each other: only the latest status matters. */
const ACCOUNT_STATUS_ALERT = {
  tag: 'account-status',
  renotify: true,
  collapseKey: 'account-status',
} satisfies AlertOptions;

/**
 * Sends dashboard notifications (account approved, warned, ...) to users and
 * super admins through the internal "Admin Panel Notifications" app, using the
 * public vibe-message SDK against this platform's own push API.
 */
@Injectable()
export class InternalNotificationService {
  private readonly logger = new Logger(InternalNotificationService.name);

  constructor(
    @InjectRepository(App)
    private readonly appRepository: Repository<App>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    private readonly webPushService: WebPushService,
    private readonly configService: ConfigService
  ) {}

  /** Finds the internal app, creating it (owned by the first super admin) on first boot. */
  async getOrCreateInternalApp(): Promise<App> {
    const existingApp = await this.appRepository.findOne({
      where: { name: INTERNAL_APP_NAME, description: INTERNAL_APP_DESCRIPTION },
    });
    if (existingApp) {
      return existingApp;
    }

    const superAdmin = await this.userRepository.findOne({
      where: { role: UserRole.SUPER_ADMIN },
      order: { created_at: 'ASC' },
    });
    if (!superAdmin) {
      throw new Error('No super admin found to create internal app');
    }

    const adminApp = this.configService.get<{
      appId?: string;
      secretKey?: string;
      publicKey?: string;
    }>('adminApp');
    const publicAppId = adminApp?.appId || 'vibe_admin_app_id';
    const secretKey = adminApp?.secretKey || 'vibe_admin_secret_key_1234567890';
    const publicKey = adminApp?.publicKey || (await this.webPushService.getPublicKey());

    const newApp = this.appRepository.create({
      user_id: superAdmin.id,
      name: INTERNAL_APP_NAME,
      description: INTERNAL_APP_DESCRIPTION,
      public_app_id: publicAppId,
      public_key: publicKey,
      secret_key: secretKey,
      is_active: true,
    });
    return this.appRepository.save(newApp);
  }

  /**
   * Public credentials of the internal app plus the user hash that lets this user's browser
   * read their own inbox (HMAC of the external user id, which is the account email).
   */
  async getPublicCredentials(
    email: string
  ): Promise<{ public_app_id: string; public_key: string; user_hash: string }> {
    const app = await this.getOrCreateInternalApp();
    return {
      public_app_id: app.public_app_id,
      public_key: app.public_key || '',
      user_hash: this.createClient(app).createUserHash(email),
    };
  }

  async notifySuperAdmins(
    title: string,
    body: string,
    data?: any,
    options?: AlertOptions
  ): Promise<void> {
    try {
      const internalApp = await this.getOrCreateInternalApp();
      const superAdmins = await this.userRepository.find({
        where: { role: UserRole.SUPER_ADMIN, status: UserStatus.APPROVED },
      });
      if (superAdmins.length === 0) {
        return;
      }

      await this.send(
        internalApp,
        superAdmins.map((admin) => admin.email),
        title,
        body,
        data,
        options
      );
    } catch (error) {
      this.logger.error('Failed to notify super admins:', error);
    }
  }

  async notifyUser(
    userId: number,
    title: string,
    body: string,
    data?: any,
    options?: AlertOptions
  ): Promise<void> {
    try {
      const internalApp = await this.getOrCreateInternalApp();
      const user = await this.userRepository.findOne({ where: { id: userId } });
      if (!user) {
        this.logger.error(`User ${userId} not found`);
        return;
      }
      await this.send(internalApp, [user.email], title, body, data, options);
    } catch (error) {
      this.logger.error(`Failed to notify user ${userId}:`, error);
    }
  }

  async notifySuperAdminNewUser(userName: string, userEmail: string): Promise<void> {
    await this.notifySuperAdmins(
      'New User Signup',
      `${userName} (${userEmail}) has signed up and is awaiting approval`,
      { type: 'new_user', email: userEmail },
      { click_action: '/super/users', tag: `new-user-${userEmail}` }
    );
  }

  async notifyUserApproved(userId: number, userName: string): Promise<void> {
    await this.notifyUser(
      userId,
      'Account Approved! 🎉',
      `Welcome ${userName}! Your account has been approved. You can now create apps.`,
      { type: 'account_approved' },
      { click_action: '/apps', ...ACCOUNT_STATUS_ALERT }
    );
  }

  async notifyUserBanned(userId: number): Promise<void> {
    await this.notifyUser(
      userId,
      'Account Suspended',
      'Your account has been suspended. Please contact the administrator.',
      { type: 'account_banned' },
      { click_action: '/', urgency: 'high', ...ACCOUNT_STATUS_ALERT }
    );
  }

  async notifyUserWarned(userId: number, message: string, warningId: number): Promise<void> {
    await this.notifyUser(
      userId,
      'Warning from Administrator',
      message,
      { type: 'warning', warningId },
      // One tag per warning: a second warning never hides the first.
      { click_action: '/profile', urgency: 'high', tag: `warning-${warningId}` }
    );
  }

  async notifyUserAppLimitChanged(userId: number, newLimit: number | null): Promise<void> {
    const limitText = newLimit === null ? 'unlimited' : newLimit.toString();
    await this.notifyUser(
      userId,
      'App Limit Updated',
      `Your app creation limit has been updated to: ${limitText}`,
      { type: 'app_limit_changed', limit: newLimit },
      { click_action: '/apps', tag: 'app-limit', renotify: true, collapseKey: 'app-limit' }
    );
  }

  /** Latest notifications sent through the internal app, decrypted. */

  async getAdminNotifications(limit = 20): Promise<any[]> {
    const internalApp = await this.getOrCreateInternalApp();
    const notifications = await this.notificationRepository.find({
      where: { app_id: internalApp.id },
      order: { created_at: 'DESC' },
      take: limit,
    });

    return notifications.map((notif) => ({
      id: notif.id,
      ...decryptNotificationPayload(notif.payload_json),
      timestamp: notif.created_at,
    }));
  }

  private async send(
    internalApp: App,
    externalUsers: string[],
    title: string,
    body: string,
    data?: any,
    { ttl, urgency, collapseKey, ...display }: AlertOptions = {}
  ): Promise<void> {
    await this.createClient(internalApp).notification({
      notificationData: { title, body, icon: INTERNAL_APP_ICON, data, ...display },
      externalUsers,
      ttl,
      urgency,
      collapseKey,
    });
  }

  private createClient(internalApp: App): NotificationServerClient {
    return initServerClient({
      baseUrl: this.configService.get<string>('app.notificationUrl') || 'http://localhost:3201/api',
      appId: internalApp.public_app_id,
      secretKey: internalApp.secret_key,
    });
  }
}
