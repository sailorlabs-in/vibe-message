import type { NotificationPayload, PushSubscription } from '@vibe-message/shared-constants';
import { ErrorCodes } from '@vibe-message/shared-constants';

import { CustomExceptionFactory } from '../exceptions/custom-exception.factory';

/**
 * Validators for the decrypted bodies of the public SDK and server endpoints
 * (their bodies are AES-encrypted, so ValidationPipe cannot see them).
 */

export interface RegisterDeviceRequest {
  appId: string;
  publicKey: string;
  externalUserId: string;
  subscription: PushSubscription;
  timezone?: string;
}

export interface UnregisterDeviceRequest {
  appId: string;
  externalUserId: string;
  endpoint?: string;
}

export interface SendPushRequest {
  appId: string;
  secretKey: string;
  targets?: {
    externalUserIds?: string[];
    all?: boolean;
  };
  notification: NotificationPayload;
  scheduledAt?: string | Date;
}

const invalid = (message: string) =>
  CustomExceptionFactory.create(ErrorCodes.VALIDATION_ERROR, message);

export const validateRegisterDevice = (data: any): RegisterDeviceRequest => {
  const { appId, publicKey, externalUserId, subscription, timezone } = data;

  if (!appId || typeof appId !== 'string') {
    throw invalid('appId is required');
  }
  if (!publicKey || typeof publicKey !== 'string') {
    throw invalid('publicKey is required');
  }
  if (!externalUserId || typeof externalUserId !== 'string') {
    throw invalid('externalUserId is required');
  }
  if (!subscription || typeof subscription !== 'object') {
    throw invalid('subscription is required');
  }
  if (!subscription.endpoint || typeof subscription.endpoint !== 'string') {
    throw invalid('subscription.endpoint is required');
  }
  if (!subscription.keys || typeof subscription.keys !== 'object') {
    throw invalid('subscription.keys is required');
  }
  if (!subscription.keys.p256dh || !subscription.keys.auth) {
    throw invalid('subscription.keys.p256dh and auth are required');
  }
  if (timezone !== undefined && timezone !== null && timezone !== '') {
    if (typeof timezone !== 'string') {
      throw invalid('timezone must be a valid IANA timezone string');
    }
    try {
      Intl.DateTimeFormat(undefined, { timeZone: timezone });
    } catch {
      throw invalid(`Invalid timezone: ${timezone}`);
    }
  }

  return { appId, publicKey, externalUserId, subscription, timezone };
};

export const validateUnregisterDevice = (data: any): UnregisterDeviceRequest => {
  const { appId, externalUserId, endpoint } = data;

  if (!appId || typeof appId !== 'string') {
    throw invalid('appId is required');
  }
  if (!externalUserId || typeof externalUserId !== 'string') {
    throw invalid('externalUserId is required');
  }

  const result: UnregisterDeviceRequest = { appId, externalUserId };
  if (endpoint && typeof endpoint === 'string') {
    result.endpoint = endpoint;
  }
  return result;
};

export const validateSendPush = (data: any): SendPushRequest => {
  const { appId, secretKey, targets, notification, scheduledAt } = data;

  if (!appId || typeof appId !== 'string') {
    throw invalid('appId is required');
  }
  if (!secretKey || typeof secretKey !== 'string') {
    throw invalid('secretKey is required');
  }
  if (!notification || typeof notification !== 'object') {
    throw invalid('notification is required');
  }

  const isSilent = notification.silent === true;
  if (!isSilent && (!notification.title || typeof notification.title !== 'string')) {
    throw invalid('notification.title is required');
  }

  const req: SendPushRequest = { appId, secretKey, targets, notification };
  if (scheduledAt) {
    const parsed = new Date(scheduledAt);
    if (Number.isNaN(parsed.getTime())) {
      throw invalid('scheduledAt must be a valid ISO date string');
    }
    req.scheduledAt = scheduledAt;
  }
  return req;
};
