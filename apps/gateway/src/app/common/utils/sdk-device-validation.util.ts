import type {
  DevicePropertyValue,
  NotificationEngagementEvent,
  PushSubscription,
} from '@vibe-message/shared-constants';
import { ErrorCodes, SdkLimits } from '@vibe-message/shared-constants';

import { CustomExceptionFactory } from '../exceptions/custom-exception.factory';

/**
 * Validators for the SDK 1.2 device routes (`/sdk/refresh-subscription`, `/sdk/topics`,
 * `/sdk/properties`, `/sdk/mute`, `/sdk/track-event`). Most bodies are AES-encrypted,
 * so ValidationPipe cannot see them.
 */

const MAX_LOG_ID = 2147483647; // Postgres int4
const MAX_EXTERNAL_USER_ID_LENGTH = 255; // device_tokens.external_user_id
const MAX_ENDPOINT_LENGTH = 2048;
const MAX_MUTE_MS = 30 * 24 * 60 * 60 * 1000;

const invalid = (message: string) =>
  CustomExceptionFactory.create(ErrorCodes.VALIDATION_ERROR, message);

/** Identifies the device(s) of a user a device-scoped call applies to. */
export interface SdkDeviceScope {
  publicKey: string;
  externalUserId: string;
  /** Only this subscription of the user; omitted = every active device of the user. */
  endpoint?: string;
}

export interface RefreshSubscriptionRequest {
  appId: string;
  oldEndpoint: string;
  subscription: PushSubscription;
  timezone?: string;
}

export interface TopicsRequest extends SdkDeviceScope {
  subscribe: string[];
  unsubscribe: string[];
}

export interface PropertiesRequest extends SdkDeviceScope {
  /** Keys to set (null values already removed). */
  set: Record<string, DevicePropertyValue>;
  /** Keys whose value was null: removed on merge. */
  remove: string[];
  replace: boolean;
}

export interface MuteRequest extends SdkDeviceScope {
  /** Null = unmute (also when the given time is already past). */
  until: Date | null;
}

export interface TrackEventRequest {
  logId: number;
  event: NotificationEngagementEvent;
  action?: string;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const validateTimezone = (timezone: unknown): string | undefined => {
  if (timezone === undefined || timezone === null || timezone === '') {
    return undefined;
  }
  if (typeof timezone !== 'string') {
    throw invalid('timezone must be a valid IANA timezone string');
  }
  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone });
  } catch {
    throw invalid(`Invalid timezone: ${timezone}`);
  }
  return timezone;
};

const validateSubscription = (subscription: unknown): PushSubscription => {
  if (!isPlainObject(subscription)) {
    throw invalid('subscription is required');
  }
  const { endpoint, keys } = subscription;
  if (!endpoint || typeof endpoint !== 'string' || endpoint.length > MAX_ENDPOINT_LENGTH) {
    throw invalid('subscription.endpoint is required');
  }
  if (!isPlainObject(keys)) {
    throw invalid('subscription.keys is required');
  }
  if (
    !keys['p256dh'] ||
    !keys['auth'] ||
    typeof keys['p256dh'] !== 'string' ||
    typeof keys['auth'] !== 'string'
  ) {
    throw invalid('subscription.keys.p256dh and auth are required');
  }
  return subscription as unknown as PushSubscription;
};

const validateScope = (data: any): SdkDeviceScope => {
  const { publicKey, externalUserId, endpoint } = data ?? {};
  if (!publicKey || typeof publicKey !== 'string') {
    throw invalid('publicKey is required');
  }
  if (!externalUserId || typeof externalUserId !== 'string') {
    throw invalid('externalUserId is required');
  }
  if (externalUserId.length > MAX_EXTERNAL_USER_ID_LENGTH) {
    throw invalid(`externalUserId must be at most ${MAX_EXTERNAL_USER_ID_LENGTH} characters`);
  }
  const scope: SdkDeviceScope = { publicKey, externalUserId };
  if (endpoint !== undefined && endpoint !== null && endpoint !== '') {
    if (typeof endpoint !== 'string' || endpoint.length > MAX_ENDPOINT_LENGTH) {
      throw invalid('endpoint must be a subscription endpoint URL');
    }
    scope.endpoint = endpoint;
  }
  return scope;
};

const validateTopicList = (value: unknown, field: string): string[] => {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw invalid(`${field} must be an array of topic names`);
  }
  for (const topic of value) {
    if (typeof topic !== 'string' || !SdkLimits.TOPIC_PATTERN.test(topic)) {
      throw invalid(
        `${field} contains an invalid topic name: topics are 1-64 characters of letters, digits and _ . ~ % -`
      );
    }
  }
  return [...new Set(value as string[])];
};

/** `POST /sdk/refresh-subscription` (plain JSON from the service worker). */
export const validateRefreshSubscription = (data: any): RefreshSubscriptionRequest => {
  const { appId, oldEndpoint, subscription, timezone } = data ?? {};
  if (!appId || typeof appId !== 'string') {
    throw invalid('appId is required');
  }
  if (!oldEndpoint || typeof oldEndpoint !== 'string' || oldEndpoint.length > MAX_ENDPOINT_LENGTH) {
    throw invalid('oldEndpoint is required');
  }
  const request: RefreshSubscriptionRequest = {
    appId,
    oldEndpoint,
    subscription: validateSubscription(subscription),
  };
  const tz = validateTimezone(timezone);
  if (tz) {
    request.timezone = tz;
  }
  return request;
};

/** `POST /sdk/topics` (decrypted payload). */
export const validateTopicsRequest = (data: any): TopicsRequest => {
  const scope = validateScope(data);
  const subscribe = validateTopicList(data?.subscribe, 'subscribe');
  const unsubscribe = validateTopicList(data?.unsubscribe, 'unsubscribe');

  if (subscribe.length + unsubscribe.length > SdkLimits.MAX_TOPICS_PER_REQUEST) {
    throw invalid(`At most ${SdkLimits.MAX_TOPICS_PER_REQUEST} topics can be changed per request`);
  }
  const unsubscribing = new Set(unsubscribe);
  const both = subscribe.find((topic) => unsubscribing.has(topic));
  if (both) {
    throw invalid(`Topic "${both}" cannot be subscribed and unsubscribed in the same request`);
  }
  return { ...scope, subscribe, unsubscribe };
};

/** `POST /sdk/properties` (decrypted payload). */
export const validatePropertiesRequest = (data: any): PropertiesRequest => {
  const scope = validateScope(data);
  const { properties, replace } = data ?? {};

  if (!isPlainObject(properties)) {
    throw invalid('properties must be an object');
  }
  if (replace !== undefined && replace !== null && typeof replace !== 'boolean') {
    throw invalid('replace must be a boolean');
  }

  const entries = Object.entries(properties);
  if (entries.length > SdkLimits.MAX_PROPERTIES_PER_DEVICE) {
    throw invalid(`At most ${SdkLimits.MAX_PROPERTIES_PER_DEVICE} properties are allowed`);
  }

  const set: Record<string, DevicePropertyValue> = {};
  const remove: string[] = [];
  for (const [key, value] of entries) {
    if (!SdkLimits.PROPERTY_KEY_PATTERN.test(key)) {
      throw invalid(
        `Invalid property key "${key}": keys are 1-64 characters of letters, digits and _ . -`
      );
    }
    if (value === null) {
      remove.push(key);
    } else if (typeof value === 'string') {
      if (value.length > SdkLimits.MAX_PROPERTY_STRING_LENGTH) {
        throw invalid(
          `Property "${key}" must be at most ${SdkLimits.MAX_PROPERTY_STRING_LENGTH} characters`
        );
      }
      set[key] = value;
    } else if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        throw invalid(`Property "${key}" must be a finite number`);
      }
      set[key] = value;
    } else if (typeof value === 'boolean') {
      set[key] = value;
    } else {
      throw invalid(`Property "${key}" must be a string, number, boolean or null`);
    }
  }

  return { ...scope, set, remove, replace: replace === true };
};

/** `POST /sdk/mute` (decrypted payload). `now` is injectable for tests. */
export const validateMuteRequest = (data: any, now = new Date()): MuteRequest => {
  const scope = validateScope(data);
  if (!data || !('until' in data)) {
    throw invalid('until is required (an ISO date string, or null to unmute)');
  }
  const { until } = data;
  if (until === null) {
    return { ...scope, until: null };
  }
  if (typeof until !== 'string') {
    throw invalid('until must be an ISO date string or null');
  }
  const parsed = new Date(until);
  if (Number.isNaN(parsed.getTime())) {
    throw invalid('until must be a valid ISO date string');
  }
  if (parsed.getTime() - now.getTime() > MAX_MUTE_MS) {
    throw invalid('until must be at most 30 days ahead');
  }
  return { ...scope, until: parsed.getTime() <= now.getTime() ? null : parsed };
};

/** `POST /sdk/track-event` (plain JSON, unauthenticated, like `/sdk/track`). */
export const validateTrackEvent = (data: any): TrackEventRequest => {
  const { logId, event, action } = data ?? {};
  if (!logId || !event) {
    throw invalid('logId and event are required');
  }
  const parsedLogId = Number(logId);
  if (!Number.isInteger(parsedLogId) || parsedLogId <= 0 || parsedLogId > MAX_LOG_ID) {
    throw invalid('Invalid logId');
  }
  if (event !== 'CLICKED' && event !== 'DISMISSED') {
    throw invalid('event must be CLICKED or DISMISSED');
  }
  const request: TrackEventRequest = { logId: parsedLogId, event };
  if (action !== undefined && action !== null && action !== '') {
    if (typeof action !== 'string' || !SdkLimits.ACTION_ID_PATTERN.test(action)) {
      throw invalid('action must be 1-64 characters of letters, digits and _ . : -');
    }
    if (event === 'CLICKED') {
      request.action = action;
    }
  }
  return request;
};
