import type {
  DevicePropertyValue,
  NotificationAction,
  NotificationPayload,
  PushDeliveryOptions,
  PushSubscription,
  PushTargets,
  PushUrgency,
} from '@vibe-message/shared-constants';
import { ErrorCodes, SdkLimits } from '@vibe-message/shared-constants';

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

/** One message of `/push/send` or `/push/batch`, after validation. */
export interface PushMessageRequest {
  notification: NotificationPayload;
  targets?: PushTargetsRequest;
  scheduledAt?: string | Date;
  options?: PushDeliveryOptions;
  idempotencyKey?: string;
}

/** `targets` as accepted by the server push API (`all` is the legacy "everyone" flag). */
export interface PushTargetsRequest extends PushTargets {
  all?: boolean;
}

export interface SendPushRequest extends PushMessageRequest {
  appId: string;
  secretKey: string;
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

const PUSH_URGENCIES: readonly PushUrgency[] = ['very-low', 'low', 'normal', 'high'];
const TEXT_DIRECTIONS = ['auto', 'ltr', 'rtl'] as const;
const MAX_VIBRATE_ITEMS = 10;
const MAX_PROPERTY_FILTER_VALUES = 50;

const isPlainObject = (value: unknown): value is Record<string, any> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isAbsent = (value: unknown): boolean => value === undefined || value === null;

const optionalString = (value: unknown, field: string): void => {
  if (!isAbsent(value) && typeof value !== 'string') {
    throw invalid(`${field} must be a string`);
  }
};

const optionalBoolean = (value: unknown, field: string): void => {
  if (!isAbsent(value) && typeof value !== 'boolean') {
    throw invalid(`${field} must be a boolean`);
  }
};

const validateActions = (actions: unknown, field: string): void => {
  if (isAbsent(actions)) {
    return;
  }
  if (!Array.isArray(actions)) {
    throw invalid(`${field} must be an array`);
  }
  if (actions.length > SdkLimits.MAX_ACTIONS) {
    throw invalid(`${field} can hold at most ${SdkLimits.MAX_ACTIONS} actions`);
  }
  actions.forEach((item: unknown, index) => {
    const path = `${field}[${index}]`;
    if (!isPlainObject(item)) {
      throw invalid(`${path} must be an object`);
    }
    const action = item as Partial<NotificationAction>;
    if (typeof action.action !== 'string' || !SdkLimits.ACTION_ID_PATTERN.test(action.action)) {
      throw invalid(`${path}.action must be 1-64 characters of letters, digits, _ . : or -`);
    }
    if (typeof action.title !== 'string' || !action.title.trim()) {
      throw invalid(`${path}.title is required`);
    }
    optionalString(action.icon, `${path}.icon`);
    optionalString(action.url, `${path}.url`);
  });
};

/**
 * Validates a notification body (title unless silent, plus the optional rich
 * fields of SDK 1.2). Returns the same object; unknown fields are kept.
 */
export const validateNotificationPayload = (
  notification: unknown,
  field = 'notification'
): NotificationPayload => {
  if (!isPlainObject(notification)) {
    throw invalid(`${field} is required`);
  }
  const n = notification as Record<string, unknown>;

  optionalBoolean(n.silent, `${field}.silent`);
  if (n.silent !== true && (!n.title || typeof n.title !== 'string')) {
    throw invalid(`${field}.title is required`);
  }
  if (n.silent === true) {
    optionalString(n.title, `${field}.title`);
  }

  for (const key of ['body', 'icon', 'image', 'click_action', 'badge', 'tag', 'lang']) {
    optionalString(n[key], `${field}.${key}`);
  }
  for (const key of ['renotify', 'requireInteraction']) {
    optionalBoolean(n[key], `${field}.${key}`);
  }

  if (!isAbsent(n.data) && typeof n.data !== 'string' && !isPlainObject(n.data)) {
    throw invalid(`${field}.data must be an object or a string`);
  }

  validateActions(n.actions, `${field}.actions`);

  if (!isAbsent(n.vibrate)) {
    if (
      !Array.isArray(n.vibrate) ||
      n.vibrate.length > MAX_VIBRATE_ITEMS ||
      !n.vibrate.every((v) => Number.isInteger(v) && (v as number) >= 0)
    ) {
      throw invalid(
        `${field}.vibrate must be an array of at most ${MAX_VIBRATE_ITEMS} non-negative integers`
      );
    }
  }

  if (!isAbsent(n.timestamp)) {
    if (typeof n.timestamp !== 'number' || !Number.isFinite(n.timestamp) || n.timestamp < 0) {
      throw invalid(`${field}.timestamp must be a number of epoch milliseconds`);
    }
  }

  if (!isAbsent(n.dir) && !TEXT_DIRECTIONS.includes(n.dir as (typeof TEXT_DIRECTIONS)[number])) {
    throw invalid(`${field}.dir must be one of ${TEXT_DIRECTIONS.join(', ')}`);
  }

  return notification as unknown as NotificationPayload;
};

const isPropertyValue = (value: unknown): value is DevicePropertyValue =>
  (typeof value === 'string' && value.length <= SdkLimits.MAX_PROPERTY_STRING_LENGTH) ||
  (typeof value === 'number' && Number.isFinite(value)) ||
  typeof value === 'boolean';

/**
 * Validates `targets`: `externalUserIds` (strings; numbers are accepted and
 * turned into strings), `topics` and `properties` against `SdkLimits`.
 * Returns undefined when no targets were given (= every active device).
 */
export const validatePushTargets = (
  targets: unknown,
  field = 'targets'
): PushTargetsRequest | undefined => {
  if (isAbsent(targets)) {
    return undefined;
  }
  if (!isPlainObject(targets)) {
    throw invalid(`${field} must be an object`);
  }
  const t = targets as Record<string, unknown>;
  const result: PushTargetsRequest = {};

  optionalBoolean(t.all, `${field}.all`);
  if (typeof t.all === 'boolean') {
    result.all = t.all;
  }

  if (!isAbsent(t.externalUserIds)) {
    if (!Array.isArray(t.externalUserIds)) {
      throw invalid(`${field}.externalUserIds must be an array of strings`);
    }
    result.externalUserIds = t.externalUserIds.map((id: unknown) => {
      if (typeof id === 'number' && Number.isFinite(id)) {
        return String(id);
      }
      if (typeof id !== 'string' || !id) {
        throw invalid(`${field}.externalUserIds must be an array of non-empty strings`);
      }
      return id;
    });
  }

  if (!isAbsent(t.topics)) {
    if (!Array.isArray(t.topics)) {
      throw invalid(`${field}.topics must be an array of strings`);
    }
    if (t.topics.length > SdkLimits.MAX_TOPICS_PER_REQUEST) {
      throw invalid(`${field}.topics can hold at most ${SdkLimits.MAX_TOPICS_PER_REQUEST} topics`);
    }
    for (const topic of t.topics) {
      if (typeof topic !== 'string' || !SdkLimits.TOPIC_PATTERN.test(topic)) {
        throw invalid(
          `${field}.topics: "${String(topic)}" is not a valid topic (1-64 characters of letters, digits, _ . ~ % or -)`
        );
      }
    }
    result.topics = [...new Set(t.topics as string[])];
  }

  if (!isAbsent(t.properties)) {
    if (!isPlainObject(t.properties)) {
      throw invalid(`${field}.properties must be an object`);
    }
    const entries = Object.entries(t.properties);
    if (entries.length > SdkLimits.MAX_PROPERTIES_PER_DEVICE) {
      throw invalid(
        `${field}.properties can hold at most ${SdkLimits.MAX_PROPERTIES_PER_DEVICE} keys`
      );
    }
    for (const [key, value] of entries) {
      if (!SdkLimits.PROPERTY_KEY_PATTERN.test(key)) {
        throw invalid(
          `${field}.properties: "${key}" is not a valid key (1-64 characters of letters, digits, _ . or -)`
        );
      }
      const values = Array.isArray(value) ? value : [value];
      if (
        values.length === 0 ||
        values.length > MAX_PROPERTY_FILTER_VALUES ||
        !values.every(isPropertyValue)
      ) {
        throw invalid(
          `${field}.properties.${key} must be a string (max ${SdkLimits.MAX_PROPERTY_STRING_LENGTH} chars), number, boolean or a non-empty array of those`
        );
      }
    }
    result.properties = t.properties as PushTargets['properties'];
  }

  return result;
};

/** Validates `options` ({ ttl, urgency, collapseKey }). Returns undefined when empty. */
export const validateDeliveryOptions = (
  options: unknown,
  field = 'options'
): PushDeliveryOptions | undefined => {
  if (isAbsent(options)) {
    return undefined;
  }
  if (!isPlainObject(options)) {
    throw invalid(`${field} must be an object`);
  }
  const o = options as Record<string, unknown>;
  const result: PushDeliveryOptions = {};

  if (!isAbsent(o.ttl)) {
    if (
      typeof o.ttl !== 'number' ||
      !Number.isInteger(o.ttl) ||
      o.ttl < 0 ||
      o.ttl > SdkLimits.MAX_TTL_SECONDS
    ) {
      throw invalid(`${field}.ttl must be an integer from 0 to ${SdkLimits.MAX_TTL_SECONDS}`);
    }
    result.ttl = o.ttl;
  }
  if (!isAbsent(o.urgency)) {
    if (!PUSH_URGENCIES.includes(o.urgency as PushUrgency)) {
      throw invalid(`${field}.urgency must be one of ${PUSH_URGENCIES.join(', ')}`);
    }
    result.urgency = o.urgency as PushUrgency;
  }
  if (!isAbsent(o.collapseKey)) {
    if (typeof o.collapseKey !== 'string' || !SdkLimits.COLLAPSE_KEY_PATTERN.test(o.collapseKey)) {
      throw invalid(`${field}.collapseKey must be 1-32 characters of letters, digits, _ or -`);
    }
    result.collapseKey = o.collapseKey;
  }

  return Object.keys(result).length ? result : undefined;
};

/** Validates an optional idempotency key (non-empty string, max 255 chars). */
export const validateIdempotencyKey = (
  key: unknown,
  field = 'idempotencyKey'
): string | undefined => {
  if (isAbsent(key) || key === '') {
    return undefined;
  }
  if (typeof key !== 'string' || key.length > SdkLimits.MAX_IDEMPOTENCY_KEY_LENGTH) {
    throw invalid(
      `${field} must be a string of at most ${SdkLimits.MAX_IDEMPOTENCY_KEY_LENGTH} characters`
    );
  }
  return key;
};

/** Validates an optional `scheduledAt` (any value `new Date()` parses). */
export const validateScheduledAt = (
  scheduledAt: unknown,
  field = 'scheduledAt'
): string | Date | undefined => {
  if (isAbsent(scheduledAt) || scheduledAt === '') {
    return undefined;
  }
  // Epoch milliseconds were accepted before (anything `new Date()` parses); keep that.
  const value = typeof scheduledAt === 'number' ? new Date(scheduledAt) : scheduledAt;
  if (
    (typeof value !== 'string' && !(value instanceof Date)) ||
    Number.isNaN(new Date(value).getTime())
  ) {
    throw invalid(`${field} must be a valid ISO date string`);
  }
  return value;
};

/** Validates one push message (notification, targets, scheduledAt, options, idempotencyKey). */
export const validatePushMessage = (data: unknown, field?: string): PushMessageRequest => {
  if (!isPlainObject(data)) {
    throw invalid(`${field ?? 'message'} must be an object`);
  }
  const prefix = field ? `${field}.` : '';
  const req: PushMessageRequest = {
    notification: validateNotificationPayload(data.notification, `${prefix}notification`),
  };
  const targets = validatePushTargets(data.targets, `${prefix}targets`);
  if (targets) {
    req.targets = targets;
  }
  const scheduledAt = validateScheduledAt(data.scheduledAt, `${prefix}scheduledAt`);
  if (scheduledAt) {
    req.scheduledAt = scheduledAt;
  }
  const options = validateDeliveryOptions(data.options, `${prefix}options`);
  if (options) {
    req.options = options;
  }
  const idempotencyKey = validateIdempotencyKey(data.idempotencyKey, `${prefix}idempotencyKey`);
  if (idempotencyKey) {
    req.idempotencyKey = idempotencyKey;
  }
  return req;
};

export const validateSendPush = (data: any): SendPushRequest => {
  const { appId, secretKey } = data ?? {};

  if (!appId || typeof appId !== 'string') {
    throw invalid('appId is required');
  }
  if (!secretKey || typeof secretKey !== 'string') {
    throw invalid('secretKey is required');
  }

  return { appId, secretKey, ...validatePushMessage(data) };
};

/**
 * Validates the envelope of `/push/batch`: `messages` must be a non-empty array
 * of at most 100 items (PUSH_BATCH_TOO_LARGE). Items are validated one by one
 * with `validatePushMessage`, so one bad message does not fail the others.
 */
export const validatePushBatch = (data: any): unknown[] => {
  const messages = data?.messages;
  if (!Array.isArray(messages) || messages.length === 0) {
    throw invalid('messages must be a non-empty array');
  }
  if (messages.length > SdkLimits.MAX_BATCH_MESSAGES) {
    throw CustomExceptionFactory.create(ErrorCodes.PUSH_BATCH_TOO_LARGE);
  }
  return messages;
};

/** Validates a notification id (positive int4; numeric strings are accepted). */
export const validateNotificationId = (value: unknown, field = 'notificationId'): number => {
  const id = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof id !== 'number' || !Number.isInteger(id) || id < 1 || id > 2147483647) {
    throw invalid(`${field} must be a positive integer`);
  }
  return id;
};
