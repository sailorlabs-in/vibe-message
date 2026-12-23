import { z } from 'zod';

/*
 * Every environment variable the backend reads. Values arrive as strings
 * (process.env / .env), so the helpers below parse them the same way the old
 * `apps/server/src/config/env.ts` did and keep its defaults.
 */

/** Required: must be present (an empty string is accepted, as before). */
const required = (key: string) =>
  z.string({ error: `Missing required environment variable: ${key}` });

/** Optional string with a default; an unset variable falls back to `def`. */
const str = (def: string) =>
  z
    .string()
    .optional()
    .transform((v) => v ?? def);

/** Optional string where an empty value means "not set". */
const optionalStr = () =>
  z
    .string()
    .optional()
    .transform((v) => (v ? v : undefined));

/** Integer with a default; empty/unset falls back to `def`. */
const int = (def: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v.trim() === '' ? def : parseInt(v, 10)))
    .pipe(z.number().int());

/** Optional integer; empty/unset stays undefined. */
const optionalInt = () =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v.trim() === '' ? undefined : parseInt(v, 10)))
    .pipe(z.number().int().optional());

/** Boolean that is true only for the string "true". */
const flag = (def: boolean) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === '' ? def : v.trim().toLowerCase() === 'true'));

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

const DEFAULT_ALLOWED_ORIGINS = 'http://localhost:5173';

export const environmentSchema = z
  .object({
    NODE_ENV: str('development'),
    // Legacy single-port variable; GATEWAY_PORT wins when both are set.
    PORT: optionalInt(),
    GATEWAY_PORT: optionalInt(),
    WORKER_PORT: int(3203),

    // Database
    DATABASE_URL: required('DATABASE_URL'),
    DB_SYNCHRONIZE: flag(false),
    DB_LOGGING: flag(false),

    // Auth
    JWT_SECRET: required('JWT_SECRET'),
    // Session cookies: a short access token plus a rotating refresh token.
    JWT_ACCESS_EXPIRATION: str('15m'),
    // Defaults to JWT_SECRET + ':refresh' (see transform below).
    JWT_REFRESH_SECRET: optionalStr(),
    // Session length with "Keep me signed in", and without it.
    JWT_REFRESH_EXPIRATION: str('7d'),
    JWT_REFRESH_EXPIRATION_SHORT_TERM: str('12h'),
    // Signs the auth cookies; defaults to JWT_SECRET.
    COOKIE_SECRET: optionalStr(),
    // Empty = Secure only in cloud production (NODE_ENV=production, not self-hosted): self-hosted
    // installs are often served over plain http, where browsers drop Secure cookies.
    COOKIE_SECURE: optionalStr(),
    COOKIE_SAME_SITE: z
      .string()
      .optional()
      .transform((v) => (v ? v.trim().toLowerCase() : 'lax'))
      .pipe(z.enum(['lax', 'strict', 'none'])),
    // Empty = host-only cookies.
    COOKIE_DOMAIN: optionalStr(),
    // RSA key pair that protects passwords in transit (PEM inline, with \n escapes allowed, or a file path).
    // Unset = a pair is generated once and shared through Redis.
    RSA_PRIVATE_KEY: optionalStr(),
    RSA_PRIVATE_KEY_PATH: optionalStr(),
    RSA_PUBLIC_KEY: optionalStr(),
    RSA_PUBLIC_KEY_PATH: optionalStr(),
    SUPER_ADMIN_EMAIL: required('SUPER_ADMIN_EMAIL'),
    SUPER_ADMIN_PASSWORD: required('SUPER_ADMIN_PASSWORD'),
    SUPER_ADMIN_NAME: str('Super Admin'),

    // Web push (VAPID). Missing or placeholder keys are generated at runtime.
    VAPID_PUBLIC_KEY: str(''),
    VAPID_PRIVATE_KEY: str(''),
    VAPID_SUBJECT: str('mailto:admin@example.com'),

    // HTTP
    ALLOWED_ORIGINS: str(DEFAULT_ALLOWED_ORIGINS),
    // Defaults to the first ALLOWED_ORIGINS entry (see transform below).
    FRONTEND_URL: z.string().optional(),
    SWAGGER_USER: str('swagger-admin'),
    SWAGGER_PASS: str(''),

    // Redis
    REDIS_URL: optionalStr(),
    REDIS_HOST: str('localhost'),
    REDIS_PORT: int(6379),
    REDIS_PASSWORD: optionalStr(),
    REDIS_USERNAME: optionalStr(),
    REDIS_DB: int(0),
    REDIS_TLS: flag(false),
    REDIS_KEY_PREFIX: str(''),

    // SMTP (empty SMTP_HOST = fall back to system_settings / console transport)
    SMTP_HOST: str(''),
    SMTP_PORT: int(587),
    SMTP_SECURE: flag(false),
    // Kept raw so SMTP_FROM can tell "unset" from "empty" (see transform below).
    SMTP_USER: z.string().optional(),
    SMTP_PASS: str(''),
    // Defaults to SMTP_USER, then service@sailorlabs.in (see transform below).
    SMTP_FROM: z.string().optional(),
    SMTP_TLS_REJECT_UNAUTHORIZED: z
      .string()
      .optional()
      .transform((v) => v !== 'false'),

    // Self-hosted / enterprise
    IS_SELF_HOSTED: flag(false),
    ENTERPRISE_KEY: optionalStr(),
    VIBE_MAIN_SERVER_URL: str('http://localhost:3201/api'),

    // Internal admin app (used for system notifications)
    ADMIN_APP_ID: str('vibe_admin_app_id'),
    ADMIN_SECRET_KEY: str('vibe_admin_secret_key_1234567890'),
    // Falls back to the VAPID public key when unset.
    ADMIN_PUBLIC_KEY: optionalStr(),
    NOTIFICATION_URL: str('http://localhost:3201/api'),

    // Payload encryption
    VIBE_SYSTEM_KEY: str('vibe_sys_k9x2m4p7q1w8e3r5t6y0u2i4o8p1a3s5'),

    // Workers
    PUSH_WORKER_CONCURRENCY: int(5),

    // Logging
    LOG_LEVEL: z
      .string()
      .optional()
      .transform((v) => (v ? v.toLowerCase() : 'info'))
      .pipe(z.enum(LOG_LEVELS)),

    // Rate limiting
    THROTTLE_TTL: int(60),
    THROTTLE_LIMIT: int(100),
  })
  .transform((env) => ({
    ...env,
    FRONTEND_URL: env.FRONTEND_URL ?? env.ALLOWED_ORIGINS.split(',')[0].trim(),
    JWT_REFRESH_SECRET: env.JWT_REFRESH_SECRET ?? `${env.JWT_SECRET}:refresh`,
    COOKIE_SECRET: env.COOKIE_SECRET ?? env.JWT_SECRET,
    COOKIE_SECURE:
      env.COOKIE_SECURE !== undefined
        ? env.COOKIE_SECURE.trim().toLowerCase() === 'true'
        : env.NODE_ENV === 'production' && !env.IS_SELF_HOSTED,
    SMTP_USER: env.SMTP_USER ?? '',
    SMTP_FROM: env.SMTP_FROM ?? env.SMTP_USER ?? 'service@sailorlabs.in',
  }));

export type Environment = z.infer<typeof environmentSchema>;

/**
 * Parses and validates environment variables (defaults to `process.env`).
 * Throws a readable error listing every invalid or missing key.
 */
export const parseEnvironment = (source: Record<string, unknown> = process.env): Environment => {
  const result = environmentSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Environment validation failed:\n${issues}`);
  }
  return result.data;
};
