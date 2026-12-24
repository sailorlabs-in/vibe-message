import { Body, Controller, HttpCode, HttpStatus, Logger, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CustomException, decryptPayload } from '@vibe-message/common';
import type { App } from '@vibe-message/database';
import { ErrorCodes } from '@vibe-message/shared-constants';

import { AppsService } from '../../apps/services/apps.service';
import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import { rethrowAsHttpError } from '../../common/utils/internal-error.util';
import {
  validateNotificationId,
  validatePushBatch,
  validatePushMessage,
  validateSendPush,
  type PushMessageRequest,
} from '../../common/utils/request-validation.util';
import { PushService } from '../../push/services/push.service';

/** `data` of a successful `/push/send` (also what an idempotency replay returns). */
interface SendPushData {
  notificationId: number;
  sent: number;
  failed: number;
  message: string;
}

interface BatchResultItem {
  index: number;
  success: boolean;
  notificationId?: number;
  errorCode?: string;
  message?: string;
}

const ENCRYPTED_BODY_SCHEMA = {
  type: 'object',
  required: ['appId', 'payload'],
  properties: {
    appId: { type: 'string', example: 'app_9f8e7d6c5b4a3210' },
    payload: {
      type: 'string',
      description:
        'AES (crypto-js) ciphertext of the JSON request, encrypted with the app secret key',
      example: 'U2FsdGVkX1+...',
    },
  },
};

@ApiTags('External Notifications APIs')
@Controller('push')
export class PushController {
  private readonly logger = new Logger(PushController.name);

  constructor(
    private readonly appsService: AppsService,
    private readonly pushService: PushService
  ) {}

  /**
   * Finds the app, decrypts `payload` with its secret key (decryption is the
   * authentication) and checks the app is active.
   */
  private async decryptServerBody(body: any): Promise<{ app: App; decrypted: any }> {
    const { appId, payload } = body ?? {};
    if (!appId || !payload || typeof appId !== 'string' || typeof payload !== 'string') {
      throw CustomExceptionFactory.create(ErrorCodes.PAYLOAD_REQUIRED);
    }

    const appInfo = await this.appsService.getAppByPublicId(appId);
    if (!appInfo) {
      throw CustomExceptionFactory.create(ErrorCodes.APP_NOT_FOUND);
    }

    let decrypted: any;
    try {
      decrypted = decryptPayload(payload, appInfo.secret_key);
    } catch {
      throw CustomExceptionFactory.create(ErrorCodes.PAYLOAD_INVALID_ENCRYPTION);
    }
    if (typeof decrypted !== 'object' || decrypted === null || Array.isArray(decrypted)) {
      throw CustomExceptionFactory.create(ErrorCodes.PAYLOAD_INVALID_ENCRYPTION);
    }

    const app = await this.appsService.validateAppCredentials(appId, appInfo.secret_key);
    return { app, decrypted };
  }

  /** Stores and queues one validated message, once per idempotency key. */
  private sendMessage(app: App, message: PushMessageRequest): Promise<SendPushData> {
    return this.pushService.runIdempotent(app.id, message.idempotencyKey, async () => {
      const targetUserIds = message.targets?.externalUserIds?.length
        ? message.targets.externalUserIds
        : undefined;

      const result = await this.pushService.sendPushNotification(
        app.id,
        message.notification,
        targetUserIds,
        message.scheduledAt,
        {
          topics: message.targets?.topics,
          properties: message.targets?.properties,
          options: message.options,
        }
      );

      return {
        notificationId: result.notificationId,
        sent: result.sent,
        failed: result.failed,
        message: result.queued
          ? 'Notification queued for delivery in background'
          : `Notification sent to ${result.sent} device(s), ${result.failed} failed`,
      };
    });
  }

  /** Server-side send: body `{ appId, payload }`, payload AES-encrypted with the app secret key. */
  @ApiOperation({
    summary: 'Send a push notification',
    description:
      'Decrypted payload: `{ notification, targets?: { externalUserIds?, topics?, properties? }, scheduledAt?, ' +
      'options?: { ttl?, urgency?, collapseKey? }, idempotencyKey? }`. All target filters AND together. ' +
      'A repeated idempotencyKey (24 h) returns the original response without sending again.',
  })
  @ApiBody({ schema: ENCRYPTED_BODY_SCHEMA })
  @ApiResponse({
    status: 200,
    description: 'Notification stored and queued',
    schema: {
      example: {
        success: true,
        data: {
          notificationId: 42,
          sent: 0,
          failed: 0,
          message: 'Notification queued for delivery in background',
        },
      },
    },
  })
  @ApiResponse({ status: 400, description: 'Invalid payload, encryption or field' })
  @Post('send')
  @HttpCode(HttpStatus.OK)
  async sendPush(@Body() body: any) {
    try {
      const { app, decrypted } = await this.decryptServerBody(body);
      const data = validateSendPush({
        ...decrypted,
        appId: app.public_app_id,
        secretKey: app.secret_key,
      });
      return { success: true, data: await this.sendMessage(app, data) };
    } catch (error) {
      rethrowAsHttpError(error, this.logger, 'POST /push/send failed');
    }
  }

  @ApiOperation({
    summary: 'Send up to 100 push notifications',
    description:
      'Decrypted payload: `{ messages: Array<{ notification, targets?, scheduledAt?, options?, idempotencyKey? }> }`. ' +
      'Each message is validated and sent on its own; one bad message does not fail the others.',
  })
  @ApiBody({ schema: ENCRYPTED_BODY_SCHEMA })
  @ApiResponse({
    status: 200,
    description: 'Per-message results, in request order',
    schema: {
      example: {
        success: true,
        data: {
          results: [
            { index: 0, success: true, notificationId: 42 },
            {
              index: 1,
              success: false,
              errorCode: 'common.validation-error',
              message: 'messages[1].notification.title is required',
            },
          ],
        },
      },
    },
  })
  @ApiResponse({ status: 400, description: 'More than 100 messages (push.batch-too-large)' })
  @Post('batch')
  @HttpCode(HttpStatus.OK)
  async sendBatch(@Body() body: any) {
    try {
      const { app, decrypted } = await this.decryptServerBody(body);
      const messages = validatePushBatch(decrypted);

      const results: BatchResultItem[] = [];
      for (const [index, raw] of messages.entries()) {
        try {
          const message = validatePushMessage(raw, `messages[${index}]`);
          const data = await this.sendMessage(app, message);
          results.push({ index, success: true, notificationId: data.notificationId });
        } catch (error) {
          results.push({ index, success: false, ...this.describeError(error, index) });
        }
      }

      return { success: true, data: { results } };
    } catch (error) {
      rethrowAsHttpError(error, this.logger, 'POST /push/batch failed');
    }
  }

  @ApiOperation({
    summary: 'Get the status of a notification',
    description:
      'Decrypted payload: `{ notificationId, includeLogs?: boolean }`. Returns the lifecycle ' +
      '(scheduled, pending, dispatched, cancelled), per-status counts with clicks and dismissals, ' +
      'and with includeLogs up to 1000 per-device logs.',
  })
  @ApiBody({ schema: ENCRYPTED_BODY_SCHEMA })
  @ApiResponse({
    status: 200,
    description: 'Notification status',
    schema: {
      example: {
        success: true,
        data: {
          notificationId: 42,
          status: 'dispatched',
          scheduledAt: null,
          dispatchedAt: '2026-01-01T10:00:00.000Z',
          cancelledAt: null,
          stats: {
            total: 3,
            pending: 0,
            sent: 1,
            delivered: 2,
            failed: 0,
            skipped: 0,
            clicked: 1,
            dismissed: 0,
          },
        },
      },
    },
  })
  @ApiResponse({ status: 404, description: 'Notification not found for this app' })
  @Post('status')
  @HttpCode(HttpStatus.OK)
  async getStatus(@Body() body: any) {
    try {
      const { app, decrypted } = await this.decryptServerBody(body);
      const notificationId = validateNotificationId(decrypted.notificationId);
      const data = await this.pushService.getNotificationStatus(
        app.id,
        notificationId,
        decrypted.includeLogs === true
      );
      return { success: true, data };
    } catch (error) {
      rethrowAsHttpError(error, this.logger, 'POST /push/status failed');
    }
  }

  @ApiOperation({
    summary: 'Cancel a scheduled notification',
    description:
      'Decrypted payload: `{ notificationId }`. Only a scheduled notification that has not been sent can be cancelled.',
  })
  @ApiBody({ schema: ENCRYPTED_BODY_SCHEMA })
  @ApiResponse({
    status: 200,
    description: 'Notification cancelled',
    schema: { example: { success: true, data: { notificationId: 42, cancelled: true } } },
  })
  @ApiResponse({ status: 404, description: 'Notification not found for this app' })
  @ApiResponse({ status: 409, description: 'Not scheduled, already sent or already cancelled' })
  @Post('cancel')
  @HttpCode(HttpStatus.OK)
  async cancel(@Body() body: any) {
    try {
      const { app, decrypted } = await this.decryptServerBody(body);
      const notificationId = validateNotificationId(decrypted.notificationId);
      await this.pushService.cancelScheduledNotification(app.id, notificationId);
      return { success: true, data: { notificationId, cancelled: true } };
    } catch (error) {
      rethrowAsHttpError(error, this.logger, 'POST /push/cancel failed');
    }
  }

  /** Error code and message of one failed batch item; unexpected errors are logged, not exposed. */
  private describeError(error: unknown, index: number): { errorCode: string; message: string } {
    if (error instanceof CustomException) {
      return { errorCode: error.errorCode, message: error.message };
    }
    this.logger.error(
      `POST /push/batch message ${index} failed: ${error instanceof Error ? error.message : String(error)}`,
      error instanceof Error ? error.stack : undefined
    );
    const internal = CustomExceptionFactory.create(ErrorCodes.INTERNAL_ERROR);
    return { errorCode: internal.errorCode, message: internal.message };
  }
}
