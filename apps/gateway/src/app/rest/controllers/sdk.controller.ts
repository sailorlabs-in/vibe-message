import { Body, Controller, Get, HttpCode, HttpStatus, Logger, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { decryptPayload } from '@vibe-message/common';
import type { App } from '@vibe-message/database';
import { ErrorCodes } from '@vibe-message/shared-constants';
import { WebPushService } from '@vibe-message/web-push';

import { AppsService } from '../../apps/services/apps.service';
import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import { rethrowAsHttpError } from '../../common/utils/internal-error.util';
import {
  validateRegisterDevice,
  validateUnregisterDevice,
} from '../../common/utils/request-validation.util';
import {
  validateMuteRequest,
  validatePropertiesRequest,
  validateRefreshSubscription,
  validateTopicsRequest,
  validateTrackEvent,
  type SdkDeviceScope,
} from '../../common/utils/sdk-device-validation.util';
import { DeviceTopicsService } from '../../devices/services/device-topics.service';
import { DevicesService } from '../../devices/services/devices.service';
import { NotificationEngagementService } from '../../push/services/notification-engagement.service';
import { PushService } from '../../push/services/push.service';
import { TrackNotificationDto } from '../dtos/request/track-notification.dto';

const MAX_LOG_ID = 2147483647; // Postgres int4

@ApiTags('External Notifications APIs')
@Controller('sdk')
export class SdkController {
  private readonly logger = new Logger(SdkController.name);

  constructor(
    private readonly appsService: AppsService,
    private readonly devicesService: DevicesService,
    private readonly deviceTopicsService: DeviceTopicsService,
    private readonly pushService: PushService,
    private readonly engagementService: NotificationEngagementService,
    private readonly webPushService: WebPushService
  ) {}

  /** Finds the app and decrypts the SDK payload with its public key. */

  private async decryptSdkBody(
    body: any
  ): Promise<{ appInfo: App; appId: string; decrypted: any }> {
    const { appId, payload } = body ?? {};
    if (!appId || !payload) {
      throw CustomExceptionFactory.create(ErrorCodes.PAYLOAD_REQUIRED);
    }

    const appInfo = await this.appsService.getAppByPublicId(appId);
    if (!appInfo) {
      throw CustomExceptionFactory.create(ErrorCodes.APP_NOT_FOUND);
    }

    try {
      return { appInfo, appId, decrypted: decryptPayload(payload, appInfo.public_key) };
    } catch {
      throw CustomExceptionFactory.create(ErrorCodes.PAYLOAD_INVALID_ENCRYPTION);
    }
  }

  /**
   * Checks the public key and that the app is active, then resolves the user's active
   * device ids the call applies to (one endpoint or all of them).
   */
  private async resolveDeviceScope(
    appId: string,
    scope: SdkDeviceScope
  ): Promise<{ app: App; deviceIds: number[] }> {
    const app = await this.appsService.validateSdkCredentials(appId, scope.publicKey);
    const deviceIds = await this.devicesService.resolveUserDeviceIds(
      app.id,
      scope.externalUserId,
      scope.endpoint
    );
    return { app, deviceIds };
  }

  @ApiOperation({
    summary: 'Get VAPID public key',
    description:
      'Returns the VAPID public key required to subscribe to push notifications via the browser PushManager API.',
  })
  @ApiResponse({
    status: 200,
    description: 'VAPID public key returned successfully',
    schema: { example: { success: true, data: { publicKey: 'BOrBn7_jKh4Q...' } } },
  })
  @Get('vapid-public-key')
  async getVapidPublicKey() {
    return { success: true, data: { publicKey: await this.webPushService.getPublicKey() } };
  }

  @Post('register-device')
  @HttpCode(HttpStatus.CREATED)
  async registerDevice(@Body() body: any) {
    try {
      const { appId, decrypted } = await this.decryptSdkBody(body);
      const data = validateRegisterDevice({ appId, ...decrypted });

      const app = await this.appsService.validateSdkCredentials(data.appId, data.publicKey);
      const device = await this.devicesService.registerDevice(
        app.id,
        data.externalUserId,
        data.subscription,
        data.timezone
      );

      return {
        success: true,
        data: { deviceId: device.id, message: 'Device registered successfully' },
      };
    } catch (error) {
      rethrowAsHttpError(error, this.logger, 'POST /sdk/register-device failed');
    }
  }

  @Post('unregister-device')
  @HttpCode(HttpStatus.OK)
  async unregisterDevice(@Body() body: any) {
    try {
      const { appInfo, appId, decrypted } = await this.decryptSdkBody(body);
      const data = validateUnregisterDevice({ appId, ...decrypted });

      await this.devicesService.unregisterDevice(appInfo.id, data.externalUserId, data.endpoint);

      return { success: true, message: 'Device unregistered successfully' };
    } catch (error) {
      rethrowAsHttpError(error, this.logger, 'POST /sdk/unregister-device failed');
    }
  }

  @ApiOperation({
    summary: 'Track notification delivery status',
    description:
      'Callback endpoint invoked by service workers or client SDKs to report delivery success (DELIVERED) or failure (FAILED) for a dispatched push notification.',
  })
  @ApiBody({ type: TrackNotificationDto, description: 'Notification delivery status payload' })
  @ApiResponse({
    status: 200,
    description: 'Notification delivery tracked successfully',
    schema: { example: { success: true, message: 'Notification delivery tracked successfully' } },
  })
  @ApiResponse({
    status: 400,
    description: 'Validation error (missing fields, invalid logId or invalid status)',
    schema: { example: { success: false, message: 'status must be DELIVERED or FAILED' } },
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error',
    schema: { example: { success: false, message: 'Internal server error' } },
  })
  @Post('track')
  @HttpCode(HttpStatus.OK)
  async trackNotification(@Body() body: TrackNotificationDto) {
    const { logId, status, errorMessage } = body ?? ({} as TrackNotificationDto);

    if (!logId || !status) {
      throw CustomExceptionFactory.create(
        ErrorCodes.VALIDATION_ERROR,
        'logId and status are required'
      );
    }

    // A safe positive int4 (guards against integer overflow in Postgres)
    const parsedLogId = Number(logId);
    if (!Number.isInteger(parsedLogId) || parsedLogId <= 0 || parsedLogId > MAX_LOG_ID) {
      throw CustomExceptionFactory.create(ErrorCodes.VALIDATION_ERROR, 'Invalid logId');
    }

    if (status !== 'DELIVERED' && status !== 'FAILED') {
      throw CustomExceptionFactory.create(
        ErrorCodes.VALIDATION_ERROR,
        'status must be DELIVERED or FAILED'
      );
    }

    try {
      await this.pushService.updateLogStatus(parsedLogId, status, errorMessage);
    } catch (error) {
      rethrowAsHttpError(error, this.logger, '[SDK Track] Error updating notification log status');
    }

    return { success: true, message: 'Notification delivery tracked successfully' };
  }

  @ApiOperation({
    summary: 'Refresh a rotated push subscription',
    description:
      'Called by the service worker on `pushsubscriptionchange`. Plain JSON (not encrypted): the old endpoint acts as the capability. Replaces the subscription of every active device of the app still on `oldEndpoint`, keeping its user, topics and properties.',
  })
  @ApiBody({
    schema: {
      example: {
        appId: 'app_123',
        oldEndpoint: 'https://fcm.googleapis.com/fcm/send/old-token',
        subscription: {
          endpoint: 'https://fcm.googleapis.com/fcm/send/new-token',
          keys: { p256dh: 'BNcR...', auth: 'kEwE...' },
        },
        timezone: 'Europe/Berlin',
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Subscription replaced',
    schema: { example: { success: true, data: { updated: 1 } } },
  })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 403, description: 'App is not active' })
  @ApiResponse({ status: 404, description: 'App not found, or no active device on oldEndpoint' })
  @Post('refresh-subscription')
  @HttpCode(HttpStatus.OK)
  async refreshSubscription(@Body() body: any) {
    try {
      const data = validateRefreshSubscription(body);
      const app = await this.appsService.getAppByPublicId(data.appId);
      if (!app) {
        throw CustomExceptionFactory.create(ErrorCodes.APP_NOT_FOUND);
      }
      if (!app.is_active) {
        throw CustomExceptionFactory.create(ErrorCodes.APP_INACTIVE);
      }
      const updated = await this.devicesService.refreshSubscription(
        app.id,
        data.oldEndpoint,
        data.subscription,
        data.timezone
      );
      return { success: true, data: { updated } };
    } catch (error) {
      rethrowAsHttpError(error, this.logger, 'POST /sdk/refresh-subscription failed');
    }
  }

  @ApiOperation({
    summary: "Subscribe or unsubscribe a user's device(s) to topics",
    description:
      'Body `{ appId, payload }`, payload = AES of `{ publicKey, externalUserId, endpoint?, subscribe?: string[], unsubscribe?: string[] }` with the app public key. With `endpoint` only that device of the user changes, otherwise every active device of the user. Empty arrays just read. Returns the resulting topics (sorted, de-duplicated).',
  })
  @ApiBody({ schema: { example: { appId: 'app_123', payload: 'U2FsdGVkX1...' } } })
  @ApiResponse({
    status: 200,
    description: 'Resulting topics',
    schema: { example: { success: true, data: { topics: ['news', 'sports'] } } },
  })
  @ApiResponse({ status: 400, description: 'Validation error or topic limit reached' })
  @ApiResponse({ status: 403, description: 'Invalid SDK credentials or app not active' })
  @ApiResponse({ status: 404, description: 'App or device not found' })
  @Post('topics')
  @HttpCode(HttpStatus.OK)
  async updateTopics(@Body() body: any) {
    try {
      const { appId, decrypted } = await this.decryptSdkBody(body);
      const data = validateTopicsRequest(decrypted);
      const { app, deviceIds } = await this.resolveDeviceScope(appId, data);
      const topics = await this.deviceTopicsService.updateTopics(
        app.id,
        deviceIds,
        data.subscribe,
        data.unsubscribe
      );
      return { success: true, data: { topics } };
    } catch (error) {
      rethrowAsHttpError(error, this.logger, 'POST /sdk/topics failed');
    }
  }

  @ApiOperation({
    summary: 'Set device properties',
    description:
      'Body `{ appId, payload }`, payload = AES of `{ publicKey, externalUserId, endpoint?, properties: Record<string, string|number|boolean|null>, replace?: boolean }` with the app public key. Merges by default (a null value deletes the key); `replace: true` replaces every property. Used for `targets.properties`.',
  })
  @ApiBody({ schema: { example: { appId: 'app_123', payload: 'U2FsdGVkX1...' } } })
  @ApiResponse({
    status: 200,
    description: 'Resulting properties',
    schema: { example: { success: true, data: { properties: { plan: 'pro', beta: true } } } },
  })
  @ApiResponse({ status: 400, description: 'Validation error or property limit reached' })
  @ApiResponse({ status: 403, description: 'Invalid SDK credentials or app not active' })
  @ApiResponse({ status: 404, description: 'App or device not found' })
  @Post('properties')
  @HttpCode(HttpStatus.OK)
  async updateProperties(@Body() body: any) {
    try {
      const { appId, decrypted } = await this.decryptSdkBody(body);
      const data = validatePropertiesRequest(decrypted);
      const { deviceIds } = await this.resolveDeviceScope(appId, data);
      const properties = await this.devicesService.updateProperties(
        deviceIds,
        data.set,
        data.remove,
        data.replace
      );
      return { success: true, data: { properties } };
    } catch (error) {
      rethrowAsHttpError(error, this.logger, 'POST /sdk/properties failed');
    }
  }

  @ApiOperation({
    summary: "Mute or unmute a user's device(s)",
    description:
      'Body `{ appId, payload }`, payload = AES of `{ publicKey, externalUserId, endpoint?, until: ISO string | null }` with the app public key. Pushes to a muted device are logged as SKIPPED. `until` null or in the past unmutes; at most 30 days ahead.',
  })
  @ApiBody({ schema: { example: { appId: 'app_123', payload: 'U2FsdGVkX1...' } } })
  @ApiResponse({
    status: 200,
    description: 'Mute state',
    schema: { example: { success: true, data: { mutedUntil: '2026-01-01T08:00:00.000Z' } } },
  })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 403, description: 'Invalid SDK credentials or app not active' })
  @ApiResponse({ status: 404, description: 'App or device not found' })
  @Post('mute')
  @HttpCode(HttpStatus.OK)
  async mute(@Body() body: any) {
    try {
      const { appId, decrypted } = await this.decryptSdkBody(body);
      const data = validateMuteRequest(decrypted);
      const { deviceIds } = await this.resolveDeviceScope(appId, data);
      const mutedUntil = await this.devicesService.setMutedUntil(deviceIds, data.until);
      return { success: true, data: { mutedUntil: mutedUntil ? mutedUntil.toISOString() : null } };
    } catch (error) {
      rethrowAsHttpError(error, this.logger, 'POST /sdk/mute failed');
    }
  }

  @ApiOperation({
    summary: 'Track a notification click or dismiss',
    description:
      'Unauthenticated callback (like /sdk/track) sent by the service worker. CLICKED records the first click (and its action button id), marks the log read and promotes PENDING/SENT to DELIVERED. DISMISSED records the first dismiss.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['logId', 'event'],
      properties: {
        logId: { type: 'number', example: 42 },
        event: { type: 'string', enum: ['CLICKED', 'DISMISSED'], example: 'CLICKED' },
        action: { type: 'string', example: 'open', description: 'Action button id (CLICKED)' },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Event tracked',
    schema: { example: { success: true, message: 'Event tracked' } },
  })
  @ApiResponse({
    status: 400,
    description: 'Validation error (missing fields, invalid logId, event or action)',
    schema: { example: { success: false, message: 'event must be CLICKED or DISMISSED' } },
  })
  @Post('track-event')
  @HttpCode(HttpStatus.OK)
  async trackEvent(@Body() body: any) {
    const data = validateTrackEvent(body);
    try {
      await this.engagementService.recordEvent(data.logId, data.event, data.action);
    } catch (error) {
      rethrowAsHttpError(error, this.logger, 'POST /sdk/track-event failed');
    }
    return { success: true, message: 'Event tracked' };
  }
}
