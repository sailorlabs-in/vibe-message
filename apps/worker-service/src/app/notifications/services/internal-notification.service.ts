import { App, User } from '@vibe-message/database';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { initServerClient, type NotificationData, type SendOptions } from 'vibe-message';

import {
  INTERNAL_APP_DESCRIPTION,
  INTERNAL_APP_ICON,
  INTERNAL_APP_NAME,
  DEFAULT_NOTIFICATION_URL,
} from '../constants/internal-app.constants';

/** Click target, buttons, grouping and delivery options of a dashboard alert. */
export type AlertOptions = Pick<NotificationData, 'click_action' | 'tag' | 'renotify' | 'actions'> &
  Pick<SendOptions, 'ttl' | 'urgency' | 'collapseKey'>;

/**
 * Sends admin-panel push notifications (e.g. HTTP cron failure alerts) through the
 * internal "Admin Panel Notifications" app. The gateway seeds that app at boot; the
 * worker only looks it up and never creates it.
 */
@Injectable()
export class InternalNotificationService {
  private readonly logger = new Logger(InternalNotificationService.name);

  constructor(
    @InjectRepository(App)
    private readonly appRepository: Repository<App>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly configService: ConfigService
  ) {}

  private findInternalApp(): Promise<App | null> {
    return this.appRepository.findOne({
      where: {
        name: INTERNAL_APP_NAME,
        description: INTERNAL_APP_DESCRIPTION,
      },
    });
  }

  async notifyUser(
    userId: number,
    title: string,
    body: string,
    data?: Record<string, unknown>,
    { ttl, urgency, collapseKey, ...display }: AlertOptions = {}
  ): Promise<void> {
    try {
      const internalApp = await this.findInternalApp();
      if (!internalApp) {
        this.logger.warn(
          `Internal app "${INTERNAL_APP_NAME}" not found (seeded by the gateway). Skipping notification for user ${userId}.`
        );
        return;
      }

      const user = await this.userRepository.findOne({ where: { id: userId } });

      if (!user) {
        this.logger.error(`User ${userId} not found`);
        return;
      }

      const vibe = initServerClient({
        baseUrl: this.configService.get<string>('app.notificationUrl') || DEFAULT_NOTIFICATION_URL,
        appId: internalApp.public_app_id,
        secretKey: internalApp.secret_key,
      });

      await vibe.notification({
        notificationData: {
          title,
          body,
          icon: INTERNAL_APP_ICON,
          data,
          ...display,
        },
        externalUsers: [user.email],
        ttl,
        urgency,
        collapseKey,
      });
    } catch (error) {
      this.logger.error(`Failed to notify user ${userId}:`, error);
    }
  }
}
