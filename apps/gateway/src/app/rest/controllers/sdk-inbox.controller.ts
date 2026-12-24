import { Body, Controller, HttpCode, HttpStatus, Logger, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { decryptPayload } from '@vibe-message/common';
import type { App } from '@vibe-message/database';
import { ErrorCodes, SdkLimits } from '@vibe-message/shared-constants';
import { createHmac, timingSafeEqual } from 'crypto';

import { AppsService } from '../../apps/services/apps.service';
import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import { rethrowAsHttpError } from '../../common/utils/internal-error.util';
import { InboxService } from '../../push/services/inbox.service';

const MAX_INT4 = 2147483647;
const MAX_EXTERNAL_USER_ID_LENGTH = 255;
const MAX_READ_IDS = 100;

/** The decrypted payload fields every inbox call carries. */
interface InboxIdentity {
  app: App;
  externalUserId: string;
  decrypted: Record<string, unknown>;
}

const ENCRYPTED_BODY_SCHEMA = {
  type: 'object',
  required: ['appId', 'payload'],
  properties: {
    appId: { type: 'string', example: 'app_abc123' },
    payload: {
      type: 'string',
      description: 'crypto-js AES ciphertext of the JSON request, keyed with the app public key',
      example: 'U2FsdGVkX1...',
    },
  },
};

const invalid = (message: string) =>
  CustomExceptionFactory.create(ErrorCodes.VALIDATION_ERROR, message);

const isPositiveInt4 = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= MAX_INT4;

/**
 * In-app inbox for SDK clients: `POST /sdk/inbox`, `POST /sdk/inbox/read`.
 * Authenticated with the app public key (encrypted body) plus a per-user
 * `userHash` = hex HMAC-SHA256(externalUserId, app secret key) made by the
 * customer's server, so one user cannot read another user's inbox.
 */
@ApiTags('External Notifications APIs')
@Controller('sdk')
export class SdkInboxController {
  private readonly logger = new Logger(SdkInboxController.name);

  constructor(
    private readonly appsService: AppsService,
    private readonly inboxService: InboxService
  ) {}

  @ApiOperation({
    summary: 'List the in-app inbox of a user',
    description:
      'Encrypted payload `{ publicKey, externalUserId, userHash, limit?, before? }`. Returns the ' +
      "user's non-silent notifications, newest first; `before` is a notification id cursor.",
  })
  @ApiBody({ schema: ENCRYPTED_BODY_SCHEMA })
  @ApiResponse({
    status: 200,
    description: 'Inbox page',
    schema: {
      example: {
        success: true,
        data: {
          items: [
            {
              notificationId: 42,
              title: 'Order shipped',
              body: 'Your order is on the way',
              click_action: 'https://example.com/orders/1',
              createdAt: '2026-12-24T10:00:00.000Z',
              readAt: null,
              clickedAt: null,
            },
          ],
          unreadCount: 1,
        },
      },
    },
  })
  @ApiResponse({ status: 400, description: 'Missing or invalid fields, or bad encryption' })
  @ApiResponse({ status: 401, description: 'Invalid user hash (inbox.invalid-user-hash)' })
  @ApiResponse({ status: 403, description: 'Invalid SDK credentials or inactive app' })
  @Post('inbox')
  @HttpCode(HttpStatus.OK)
  async getInbox(@Body() body: any) {
    try {
      const { app, externalUserId, decrypted } = await this.authenticate(body);

      let limit: number = SdkLimits.INBOX_DEFAULT_LIMIT;
      if (decrypted.limit !== undefined && decrypted.limit !== null) {
        const value = decrypted.limit;
        if (
          typeof value !== 'number' ||
          !Number.isInteger(value) ||
          value < 1 ||
          value > SdkLimits.INBOX_MAX_LIMIT
        ) {
          throw invalid(`limit must be an integer between 1 and ${SdkLimits.INBOX_MAX_LIMIT}`);
        }
        limit = value;
      }

      let before: number | undefined;
      if (decrypted.before !== undefined && decrypted.before !== null) {
        if (!isPositiveInt4(decrypted.before)) {
          throw invalid('before must be a positive integer notification id');
        }
        before = decrypted.before;
      }

      const data = await this.inboxService.getInbox(app.id, externalUserId, limit, before);
      return { success: true, data };
    } catch (error) {
      rethrowAsHttpError(error, this.logger, 'POST /sdk/inbox failed');
    }
  }

  @ApiOperation({
    summary: 'Mark inbox notifications read',
    description:
      'Encrypted payload `{ publicKey, externalUserId, userHash, notificationIds? }`. Omit ' +
      '`notificationIds` to mark everything read. Returns the new unread count.',
  })
  @ApiBody({ schema: ENCRYPTED_BODY_SCHEMA })
  @ApiResponse({
    status: 200,
    description: 'Marked read',
    schema: { example: { success: true, data: { unreadCount: 0 } } },
  })
  @ApiResponse({ status: 400, description: 'Missing or invalid fields, or bad encryption' })
  @ApiResponse({ status: 401, description: 'Invalid user hash (inbox.invalid-user-hash)' })
  @ApiResponse({ status: 403, description: 'Invalid SDK credentials or inactive app' })
  @Post('inbox/read')
  @HttpCode(HttpStatus.OK)
  async markRead(@Body() body: any) {
    try {
      const { app, externalUserId, decrypted } = await this.authenticate(body);

      let notificationIds: number[] | undefined;
      if (decrypted.notificationIds !== undefined && decrypted.notificationIds !== null) {
        const ids = decrypted.notificationIds;
        if (!Array.isArray(ids)) {
          throw invalid('notificationIds must be an array of notification ids');
        }
        if (ids.length > MAX_READ_IDS) {
          throw invalid(`notificationIds can hold at most ${MAX_READ_IDS} ids`);
        }
        if (!ids.every(isPositiveInt4)) {
          throw invalid('notificationIds must contain positive integer ids');
        }
        notificationIds = [...new Set(ids as number[])];
      }

      const unreadCount = await this.inboxService.markRead(app.id, externalUserId, notificationIds);
      return { success: true, data: { unreadCount } };
    } catch (error) {
      rethrowAsHttpError(error, this.logger, 'POST /sdk/inbox/read failed');
    }
  }

  /**
   * Decrypts the body with the app public key, checks the public key and that the
   * app is active, then verifies the user hash.
   */
  private async authenticate(body: any): Promise<InboxIdentity> {
    const { appId, payload } = body ?? {};
    if (!appId || typeof appId !== 'string' || !payload || typeof payload !== 'string') {
      throw CustomExceptionFactory.create(ErrorCodes.PAYLOAD_REQUIRED);
    }

    const appInfo = await this.appsService.getAppByPublicId(appId);
    if (!appInfo) {
      throw CustomExceptionFactory.create(ErrorCodes.APP_NOT_FOUND);
    }

    let decrypted: unknown;
    try {
      decrypted = decryptPayload(payload, appInfo.public_key);
    } catch {
      throw CustomExceptionFactory.create(ErrorCodes.PAYLOAD_INVALID_ENCRYPTION);
    }
    if (!decrypted || typeof decrypted !== 'object' || Array.isArray(decrypted)) {
      throw invalid('payload must be a JSON object');
    }
    const fields = decrypted as Record<string, unknown>;

    if (!fields.publicKey || typeof fields.publicKey !== 'string') {
      throw invalid('publicKey is required');
    }
    const { externalUserId } = fields;
    if (
      !externalUserId ||
      typeof externalUserId !== 'string' ||
      externalUserId.length > MAX_EXTERNAL_USER_ID_LENGTH
    ) {
      throw invalid('externalUserId is required');
    }

    const app = await this.appsService.validateSdkCredentials(appId, fields.publicKey);

    if (!this.isValidUserHash(externalUserId, fields.userHash, app.secret_key)) {
      throw CustomExceptionFactory.create(ErrorCodes.INBOX_INVALID_USER_HASH);
    }

    return { app, externalUserId, decrypted: fields };
  }

  /** Constant-time check of `userHash` against HMAC-SHA256(externalUserId, secret key). */
  private isValidUserHash(externalUserId: string, userHash: unknown, secretKey: string): boolean {
    if (typeof userHash !== 'string' || !userHash || !secretKey) {
      return false;
    }
    const expected = Buffer.from(
      createHmac('sha256', secretKey).update(externalUserId, 'utf8').digest('hex'),
      'utf8'
    );
    const given = Buffer.from(userHash.toLowerCase(), 'utf8');
    return given.length === expected.length && timingSafeEqual(given, expected);
  }
}
