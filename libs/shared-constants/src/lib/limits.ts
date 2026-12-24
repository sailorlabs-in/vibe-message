/** Validation limits shared by the gateway, the worker and the SDK docs (SDK 1.2). */
export const SdkLimits = {
  /** Topic names. */
  TOPIC_PATTERN: /^[A-Za-z0-9_.~%-]{1,64}$/,
  MAX_TOPICS_PER_DEVICE: 100,
  MAX_TOPICS_PER_REQUEST: 50,
  /** Device property keys. */
  PROPERTY_KEY_PATTERN: /^[A-Za-z0-9_.-]{1,64}$/,
  MAX_PROPERTIES_PER_DEVICE: 50,
  MAX_PROPERTY_STRING_LENGTH: 256,
  /** Web Push `Topic` header (collapse key). */
  COLLAPSE_KEY_PATTERN: /^[A-Za-z0-9_-]{1,32}$/,
  MAX_TTL_SECONDS: 2419200,
  MAX_ACTIONS: 2,
  ACTION_ID_PATTERN: /^[A-Za-z0-9_.:-]{1,64}$/,
  MAX_BATCH_MESSAGES: 100,
  MAX_IDEMPOTENCY_KEY_LENGTH: 255,
  IDEMPOTENCY_TTL_SECONDS: 86400,
  INBOX_DEFAULT_LIMIT: 20,
  INBOX_MAX_LIMIT: 100,
  MAX_FREQUENCY_CAP_PER_DAY: 100,
  /** Quiet hours 'HH:MM' (24 h). */
  TIME_OF_DAY_PATTERN: /^([01]\d|2[0-3]):[0-5]\d$/,
} as const;

/** Redis key prefixes (a contract between gateway and worker). */
export const SdkRedisKeys = {
  /** `push:idem:<appId>:<idempotencyKey>` → JSON of the original /push/send `data`. */
  idempotency: (appId: number, key: string) => `push:idem:${appId}:${key}`,
  /** `push:fcap:<deviceId>:<YYYY-MM-DD in the device timezone>` → count, expires after 48 h. */
  frequencyCap: (deviceId: number, localDate: string) => `push:fcap:${deviceId}:${localDate}`,
} as const;
