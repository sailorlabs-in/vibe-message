# @vibe-message/web-push

Global `WebPushModule` / `WebPushService` wrapping the `web-push` package (`type:infra`).

- Keys come from the `vapid` config namespace (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`).
- When the keys are missing or placeholders (`isDummyVapidKey`), a pair is generated once and stored in Redis under `vibe:vapid-keys` (`SET NX`), so the gateway and the worker always use the same pair. Set real keys in production: devices subscribed with one public key cannot receive pushes signed by another.
- `getPublicKey()` (served at `GET /sdk/vapid-public-key`), `sendNotification(subscription, payload)`, and `getDevicePlatform(subscriptionJson)` (also exported as a function).
