import type { DevicePropertyValue } from '../types';

/** Same rules as the gateway (`SdkLimits` in @vibe-message/shared-constants). */
export const TOPIC_PATTERN = /^[A-Za-z0-9_.~%-]{1,64}$/;
export const MAX_TOPICS_PER_REQUEST = 50;
export const PROPERTY_KEY_PATTERN = /^[A-Za-z0-9_.-]{1,64}$/;
export const MAX_PROPERTIES_PER_DEVICE = 50;
export const MAX_PROPERTY_STRING_LENGTH = 256;
export const MAX_MUTE_HOURS = 30 * 24;

/** Turns `topic | topics` into a validated, de-duplicated array. */
export function normalizeTopics(input: string | string[]): string[] {
  const list = Array.isArray(input) ? input : [input];
  const unique: string[] = [];
  for (const topic of list) {
    if (typeof topic !== 'string' || !TOPIC_PATTERN.test(topic)) {
      throw new Error(
        `Invalid topic "${String(topic)}": use 1-64 characters of A-Z, a-z, 0-9, "_", ".", "~", "%" or "-"`
      );
    }
    if (unique.indexOf(topic) === -1) {
      unique.push(topic);
    }
  }
  if (unique.length === 0) {
    throw new Error('At least one topic is required');
  }
  if (unique.length > MAX_TOPICS_PER_REQUEST) {
    throw new Error(`At most ${MAX_TOPICS_PER_REQUEST} topics can be changed in one call`);
  }
  return unique;
}

/** Validates a properties patch (`null` deletes a key). */
export function validateProperties(properties: Record<string, DevicePropertyValue | null>): void {
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) {
    throw new Error('Properties must be an object');
  }
  const keys = Object.keys(properties);
  if (keys.length > MAX_PROPERTIES_PER_DEVICE) {
    throw new Error(`At most ${MAX_PROPERTIES_PER_DEVICE} properties are allowed`);
  }
  for (const key of keys) {
    if (!PROPERTY_KEY_PATTERN.test(key)) {
      throw new Error(
        `Invalid property key "${key}": use 1-64 characters of A-Z, a-z, 0-9, "_", "." or "-"`
      );
    }
    const value = properties[key];
    if (value === null || typeof value === 'boolean') {
      continue;
    }
    if (typeof value === 'number') {
      if (!isFinite(value)) {
        throw new Error(`Property "${key}" must be a finite number`);
      }
      continue;
    }
    if (typeof value === 'string') {
      if (value.length > MAX_PROPERTY_STRING_LENGTH) {
        throw new Error(
          `Property "${key}" is longer than ${MAX_PROPERTY_STRING_LENGTH} characters`
        );
      }
      continue;
    }
    throw new Error(`Property "${key}" must be a string, number, boolean or null`);
  }
}

/** `Date` or a number of hours from now → ISO string (max 30 days ahead). */
export function resolveMuteUntil(until: Date | number): string {
  let date: Date;
  if (until instanceof Date) {
    date = until;
  } else if (typeof until === 'number' && isFinite(until) && until > 0) {
    if (until > MAX_MUTE_HOURS) {
      throw new Error(`Notifications can be muted for at most ${MAX_MUTE_HOURS} hours (30 days)`);
    }
    date = new Date(Date.now() + until * 60 * 60 * 1000);
  } else {
    throw new Error('mute() expects a Date or a positive number of hours');
  }
  if (isNaN(date.getTime())) {
    throw new Error('mute() received an invalid Date');
  }
  return date.toISOString();
}
