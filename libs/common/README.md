# @vibe-message/common

Cross-cutting HTTP pieces and crypto helpers shared by the backend apps (`type:common`).

- `GlobalExceptionFilter`: turns every error into `{ success: false, statusCode, errorCode, message, errors?, path, timestamp, correlationId }`. 5xx messages are never exposed; the full error is logged with the correlation id.
- `CustomException(errorCode, statusCode, message, errors?)`: thrown through the gateway's `CustomExceptionFactory`.
- `ResponseInterceptor`: wraps results as `{ success: true, data }`, but passes through any object that already has a boolean `success` key, so existing response bodies keep their shape.
- `RequestIdMiddleware`: reads or creates `x-request-id`, used as the correlation id.
- Payload crypto (crypto-js AES): `encryptPayload` / `decryptPayload` (SDK payloads keyed by the app's public or secret key), `encryptNotificationPayload` / `decryptNotificationPayload` / `isPayloadEncrypted` (notification payloads at rest, keyed by `VIBE_SYSTEM_KEY`), `generateAppId` (`app_…`), `generateSecretKey` (`sk_…`). The SDK (`libs/sdk/src/utils/crypto.ts`) and the frontend must stay byte-compatible with these.
