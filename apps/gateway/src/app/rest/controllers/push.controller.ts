import { Body, Controller, HttpCode, HttpStatus, Logger, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { decryptPayload } from '@vibe-message/common';
import { ErrorCodes } from '@vibe-message/shared-constants';

import { AppsService } from '../../apps/services/apps.service';
import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import { rethrowAsHttpError } from '../../common/utils/internal-error.util';
import { validateSendPush } from '../../common/utils/request-validation.util';
import { PushService } from '../../push/services/push.service';

@ApiTags('External Notifications APIs')
@Controller('push')
export class PushController {
  private readonly logger = new Logger(PushController.name);

  constructor(
    private readonly appsService: AppsService,
    private readonly pushService: PushService
  ) {}

  /** Server-side send: body `{ appId, payload }`, payload AES-encrypted with the app secret key. */
  @Post('send')
  @HttpCode(HttpStatus.OK)
  async sendPush(@Body() body: any) {
    try {
      const { appId, payload } = body ?? {};
      if (!appId || !payload) {
        throw CustomExceptionFactory.create(ErrorCodes.PAYLOAD_REQUIRED);
      }

      const appInfo = await this.appsService.getAppByPublicId(appId);
      if (!appInfo) {
        throw CustomExceptionFactory.create(ErrorCodes.APP_NOT_FOUND);
      }

      let decrypted: any = {};
      try {
        decrypted = decryptPayload(payload, appInfo.secret_key);
      } catch {
        throw CustomExceptionFactory.create(ErrorCodes.PAYLOAD_INVALID_ENCRYPTION);
      }

      const data = validateSendPush({ appId, secretKey: appInfo.secret_key, ...decrypted });
      const app = await this.appsService.validateAppCredentials(data.appId, data.secretKey);

      const targetUserIds =
        data.targets?.externalUserIds && data.targets.externalUserIds.length > 0
          ? data.targets.externalUserIds
          : undefined;

      const result = await this.pushService.sendPushNotification(
        app.id,
        data.notification,
        targetUserIds,
        data.scheduledAt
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
    } catch (error) {
      rethrowAsHttpError(error, this.logger, 'POST /push/send failed');
    }
  }
}
