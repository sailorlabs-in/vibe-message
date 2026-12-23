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
import { DevicesService } from '../../devices/services/devices.service';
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
    private readonly pushService: PushService,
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
}
