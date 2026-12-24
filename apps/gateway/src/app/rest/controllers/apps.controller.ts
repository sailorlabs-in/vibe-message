import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { ErrorCodes, type JwtPayload } from '@vibe-message/shared-constants';
import { WebPushService } from '@vibe-message/web-push';

import { AUTH_COOKIES } from '../../auth/constants/auth.constants';
import type { AppWithStats, CreateAppRequest, UpdateAppRequest } from '../../apps/types/app.types';
import { AppsService, type AppDeliverySettingsUpdate } from '../../apps/services/apps.service';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ApprovedGuard } from '../../auth/guards/approved.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import {
  validateDeliveryOptions,
  validateNotificationId,
  validateNotificationPayload,
  validatePushTargets,
} from '../../common/utils/request-validation.util';
import { DeviceTopicsService } from '../../devices/services/device-topics.service';
import { DevicesService } from '../../devices/services/devices.service';
import { DripService } from '../../drip/services/drip.service';
import { PushService } from '../../push/services/push.service';
import { InternalNotificationService } from '../../system/services/internal-notification.service';
import { UsersService } from '../../users/services/users.service';
import {
  SendDirectPushDto,
  ShareAppMemberDto,
  UpdateAppMemberRoleDto,
} from '../dtos/request/apps.dto';

/** Throws when the caller only has viewer access to the app. */
function assertNotViewer(app: AppWithStats, message: string): void {
  if (app.currentUserRole === 'viewer') {
    throw CustomExceptionFactory.create(ErrorCodes.APP_VIEWER_FORBIDDEN, message);
  }
}

@ApiTags('Apps')
@ApiCookieAuth(AUTH_COOKIES.ACCESS_TOKEN)
@UseGuards(JwtAuthGuard)
@Controller('apps')
export class AppsController {
  constructor(
    private readonly appsService: AppsService,
    private readonly internalNotificationService: InternalNotificationService,
    private readonly pushService: PushService,
    private readonly devicesService: DevicesService,
    private readonly deviceTopicsService: DeviceTopicsService,
    private readonly dripService: DripService,
    private readonly usersService: UsersService
  ) {}

  @UseGuards(ApprovedGuard)
  @Get()
  async getUserApps(@CurrentUser() user: JwtPayload, @Query('userId') userId?: string) {
    const targetUserId = userId ? parseInt(userId, 10) : undefined;
    const apps = await this.appsService.getUserApps(user.userId, user.role, targetUserId);
    return { success: true, data: apps };
  }

  @UseGuards(ApprovedGuard)
  @Post()
  async createApp(@CurrentUser() user: JwtPayload, @Body() data: CreateAppRequest) {
    const app = await this.appsService.createApp(user.userId, data);
    return { success: true, data: app };
  }

  @Get('system/public')
  async getSystemAppPublic() {
    const app = await this.internalNotificationService.getOrCreateInternalApp();
    return {
      success: true,
      data: { public_app_id: app.public_app_id, public_key: app.public_key || '' },
    };
  }

  @UseGuards(ApprovedGuard)
  @Get(':id')
  async getAppById(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const app = await this.appsService.getAppById(id, user.userId, user.role);
    return { success: true, data: app };
  }

  @UseGuards(ApprovedGuard)
  @Patch(':id')
  async updateApp(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() data: UpdateAppRequest & AppDeliverySettingsUpdate
  ) {
    const app = await this.appsService.updateApp(id, user.userId, user.role, data);
    return { success: true, data: app };
  }

  @UseGuards(ApprovedGuard)
  @Post(':id/rotate-secret')
  async rotateAppSecret(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const app = await this.appsService.rotateAppSecret(id, user.userId, user.role);
    return { success: true, data: app };
  }

  @UseGuards(ApprovedGuard)
  @Delete(':id')
  async deleteApp(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    await this.appsService.deleteApp(id, user.userId, user.role);
    return { success: true, message: 'App deleted successfully' };
  }

  @UseGuards(ApprovedGuard)
  @Get(':id/notifications')
  async getAppNotifications(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Query('scheduled') scheduled?: string
  ) {
    const app = await this.appsService.getAppById(id, user.userId, user.role);
    const notifications = await this.pushService.getAppNotifications(
      app.id,
      100,
      scheduled === 'true'
    );
    const stats = await this.appsService.getNotificationStats(notifications.map((n) => n.id));
    const rows = notifications.map((n) => ({
      ...n,
      cancelled_at: n.cancelled_at ?? null,
      stats: stats.get(n.id),
    }));
    return { success: true, data: rows };
  }

  @UseGuards(ApprovedGuard)
  @Post(':id/notifications/:notificationId/cancel')
  async cancelScheduledNotification(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('notificationId') notificationId: string
  ) {
    const notificationIdNum = validateNotificationId(notificationId);
    const app = await this.appsService.getAppById(id, user.userId, user.role);
    assertNotViewer(app, 'Viewers cannot cancel scheduled notifications');
    await this.pushService.cancelScheduledNotification(app.id, notificationIdNum);
    return { success: true, data: { notificationId: notificationIdNum, cancelled: true } };
  }

  @UseGuards(ApprovedGuard)
  @Get(':id/topics')
  async getAppTopics(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const app = await this.appsService.getAppById(id, user.userId, user.role);
    const topics = await this.deviceTopicsService.listAppTopics(app.id);
    return { success: true, data: topics };
  }

  @UseGuards(ApprovedGuard)
  @Delete(':id/notifications')
  async clearAppNotifications(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const app = await this.appsService.getAppById(id, user.userId, user.role);
    assertNotViewer(app, 'Viewers cannot clear notification history');
    await this.pushService.clearAppNotifications(app.id);
    return { success: true, message: 'Notification history cleared successfully' };
  }

  @UseGuards(ApprovedGuard)
  @Delete(':id/notifications/:notificationId')
  async deleteNotification(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('notificationId') notificationId: string
  ) {
    const app = await this.appsService.getAppById(id, user.userId, user.role);
    assertNotViewer(app, 'Viewers cannot delete notifications');
    await this.pushService.deleteNotification(app.id, parseInt(notificationId, 10));
    return { success: true, message: 'Notification deleted successfully' };
  }

  @UseGuards(ApprovedGuard)
  @Get(':id/notifications/:notificationId/preview-payload')
  async getNotificationPayloadPreview(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('notificationId') notificationId: string
  ) {
    const app = await this.appsService.getAppById(id, user.userId, user.role);
    const preview = await this.pushService.getNotificationPayloadPreview(
      app.id,
      parseInt(notificationId, 10)
    );
    return { success: true, data: preview };
  }

  @UseGuards(ApprovedGuard)
  @Get(':id/notifications/:notificationId/logs')
  async getNotificationLogs(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('notificationId') notificationId: string
  ) {
    const app = await this.appsService.getAppById(id, user.userId, user.role);
    const logs = await this.pushService.getNotificationLogs(app.id, parseInt(notificationId, 10));
    const mappedLogs = logs.map((log) => ({
      id: log.id,
      notification_id: log.notification_id,
      device_token_id: log.device_token_id,
      status: log.status,
      error_message: log.error_message,
      sent_at: log.sent_at,
      device_token: log.device_token
        ? {
            id: log.device_token.id,
            external_user_id: log.device_token.external_user_id,
            platform: WebPushService.getDevicePlatform(log.device_token.subscription_json),
          }
        : undefined,
    }));
    return { success: true, data: mappedLogs };
  }

  @UseGuards(ApprovedGuard)
  @Get(':id/subscribers')
  async getAppSubscribers(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const app = await this.appsService.getAppById(id, user.userId, user.role);
    const devices = await this.devicesService.getDevicesByApp(app.id);
    const topicsByDevice = await this.deviceTopicsService.topicsByDevice(devices.map((d) => d.id));
    const subscribers = devices.map((d) => ({
      id: d.id,
      external_user_id: d.external_user_id,
      is_active: d.is_active,
      created_at: d.created_at,
      updated_at: d.updated_at,
      platform: WebPushService.getDevicePlatform(d.subscription_json),
      properties: d.properties ?? {},
      topics: topicsByDevice.get(d.id) ?? [],
      muted_until: d.muted_until ?? null,
    }));
    return { success: true, data: subscribers };
  }

  @UseGuards(ApprovedGuard)
  @Delete(':id/subscribers')
  async clearAppSubscribers(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const app = await this.appsService.getAppById(id, user.userId, user.role);
    assertNotViewer(app, 'Viewers cannot clear subscribers');
    await this.devicesService.unregisterAllDevicesForApp(app.id);
    return { success: true, message: 'All devices unregistered successfully for this app' };
  }

  @UseGuards(ApprovedGuard)
  @Post(':id/push')
  async sendPushNotificationDirectly(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: SendDirectPushDto
  ) {
    const app = await this.appsService.getAppById(id, user.userId, user.role);
    assertNotViewer(app, 'Viewers cannot send push notifications');
    const notification = validateNotificationPayload(body.notification);
    const targets = validatePushTargets(body.targets);
    const options = validateDeliveryOptions(body.options);
    const targetUserIds = targets?.externalUserIds?.length ? targets.externalUserIds : undefined;
    const result = await this.pushService.sendPushNotification(
      app.id,
      notification,
      targetUserIds,
      body.scheduledAt,
      {
        topics: targets?.topics,
        properties: targets?.properties,
        options,
        createdBy: user.userId,
      }
    );
    return {
      success: true,
      data: {
        notificationId: result.notificationId,
        sent: result.sent,
        failed: result.failed,
        message: result.queued
          ? 'Notification queued for delivery in background'
          : `Notification sent to ${result.sent} device(s), ${result.failed} failed`,
      },
    };
  }

  @Get('user/warnings')
  async getUserWarnings(@CurrentUser() user: JwtPayload) {
    const warnings = await this.usersService.getUserWarnings(user.userId);
    return { success: true, data: warnings };
  }

  @UseGuards(ApprovedGuard)
  @Get(':id/drip-campaign')
  async getDripCampaign(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const app = await this.appsService.getAppById(id, user.userId, user.role);
    const campaign = await this.dripService.getDripCampaign(app.id);
    return { success: true, data: campaign };
  }

  @UseGuards(ApprovedGuard)
  @Post(':id/drip-campaign')
  async saveDripCampaign(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,

    @Body() body: any
  ) {
    const { name, steps, is_active } = body;
    const campaignName = typeof name === 'string' && name.trim() ? name.trim() : 'Drip Campaign';
    const isActive = typeof is_active === 'boolean' ? is_active : true;
    const app = await this.appsService.getAppById(id, user.userId, user.role);
    assertNotViewer(app, 'Viewers cannot save drip campaigns');
    const campaign = await this.dripService.saveDripCampaign(app.id, campaignName, steps, isActive);
    return { success: true, data: campaign };
  }

  @UseGuards(ApprovedGuard)
  @Delete(':id/drip-campaign')
  async deactivateDripCampaign(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const app = await this.appsService.getAppById(id, user.userId, user.role);
    assertNotViewer(app, 'Viewers cannot deactivate drip campaigns');
    await this.dripService.deactivateDripCampaign(app.id);
    return { success: true, message: 'Drip campaign deactivated successfully' };
  }

  @UseGuards(ApprovedGuard)
  @Get(':id/members')
  async getMembers(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const members = await this.appsService.getAppMembers(id, user.userId, user.role);
    return { success: true, data: members };
  }

  @UseGuards(ApprovedGuard)
  @Post(':id/members')
  async shareApp(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: ShareAppMemberDto
  ) {
    const result = await this.appsService.shareApp(
      id,
      user.userId,
      user.role,
      body.email,
      body.role
    );
    return { success: true, data: result };
  }

  @UseGuards(ApprovedGuard)
  @Patch(':id/members/:userId')
  async updateMemberRole(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('userId') memberUserId: string,
    @Body() body: UpdateAppMemberRoleDto
  ) {
    const result = await this.appsService.updateAppMemberRole(
      id,
      user.userId,
      user.role,
      parseInt(memberUserId, 10),
      body.role
    );
    return { success: true, data: result };
  }

  @UseGuards(ApprovedGuard)
  @Delete(':id/members/:userId')
  async removeMember(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('userId') memberUserId: string
  ) {
    const result = await this.appsService.removeAppMember(
      id,
      user.userId,
      user.role,
      parseInt(memberUserId, 10)
    );
    return { success: true, data: result };
  }
}
