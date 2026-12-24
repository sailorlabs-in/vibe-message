# Vibe Message SDK

Lightweight JavaScript SDK for web push notifications — a modern Firebase Cloud Messaging alternative.

[![npm version](https://img.shields.io/npm/v/vibe-message.svg)](https://www.npmjs.com/package/vibe-message)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

## 🎯 Live Demo

> Try a working demo at **[vibemessage.sailorlabs.in/demo-app](https://vibemessage.sailorlabs.in/demo-app)**

**New in 1.2.0:** topics, device properties and mute, click and dismiss tracking, action buttons and other rich fields, delivery options (TTL, urgency, collapse key), idempotent sends, batch send, status and cancel, an in-app inbox, a soft-ask prompt, a preference center, foreground toasts, an iOS install guide, React bindings (`vibe-message/react`) and the `test` / `doctor` CLI commands. Everything is backward compatible: see [Upgrading from 1.1](#upgrading-from-11).

---

## Contents

- [Getting started](#getting-started)
- [Client SDK](#client-sdk-frontend): [support and permission](#support-and-permission) · [subscription refresh](#subscription-refresh) · [login and logout](#login-and-logout) · [click handling](#click-handling) · [topics](#topics) · [properties](#properties) · [mute](#mute)
- [Server SDK](#server-sdk-backend--nodejs): [rich notifications](#rich-notifications) · [targeting](#targeting) · [delivery options](#delivery-options) · [idempotency](#idempotency) · [batch, status and cancel](#batch-status-and-cancel) · [quiet hours and frequency cap](#quiet-hours-and-frequency-cap)
- [In-app inbox](#in-app-inbox)
- [UI widgets](#ui-widgets): [soft-ask](#soft-ask-prompt) · [preference center](#preference-center) · [foreground toasts](#foreground-toasts) · [iOS install guide](#ios-install-guide)
- [React](#react-vibe-messagereact)
- [CLI](#cli)
- [Upgrading from 1.1](#upgrading-from-11)
- [API reference](#api-reference)

---

## Getting Started

### Step 1 — Create an Account

Sign up at [vibemessage.sailorlabs.in](https://vibemessage.sailorlabs.in) to access the admin panel.

### Step 2 — Create an App

Once logged in, create a new app from the dashboard. After creation you will receive three credentials:

| Credential     | Where to use                          |
| -------------- | ------------------------------------- |
| **App ID**     | Both client SDK & server SDK          |
| **Public Key** | Client SDK (frontend)                 |
| **Secret Key** | Server SDK only (backend — keep safe) |

> **⚠️ Important:** Never expose your **Secret Key** on the frontend. It must only be used in server-side (Node.js) environments.

### Step 3 — Install the SDK

```bash
npm install vibe-message
```

### Step 4 — Generate the Service Worker

Run this once in your project root (React / Vite / Next.js / plain HTML):

```bash
npx vibe-message init
```

This auto-detects your `public` directory and creates a `push-sw.js` service-worker file required for background notifications. Run `npx vibe-message doctor` to check the setup.

---

## Client SDK (Frontend)

Use the **App ID** and **Public Key** obtained from Step 2.

### Initialize

```javascript
import { initNotificationClient } from 'vibe-message';

const client = initNotificationClient({
  appId: 'your-app-id',
  publicKey: 'your-public-key',
  // baseUrl: 'https://vibemessage.sailorlabs.in/api'  ← default, override if self-hosting
  // debug: true,             ← log every step to the console
  // autoSync: true,          ← default: report rotated subscriptions on start
  // foregroundToasts: true,  ← show an in-page toast for pushes while the tab is visible
});
```

Create the client in the browser only (its constructor reads `navigator`). Importing the package during SSR is safe.

### Register a Device

Call this when the user logs in or when you want to start receiving notifications:

```javascript
await client.registerDevice({
  externalUserId: 'user-123',
  serviceWorkerPath: '/push-sw.js', // optional, defaults to '/push-sw.js'
  serviceWorkerScope: '/', // optional, defaults to '/'
});
```

### Listen for Messages

```javascript
// Foreground — app is visible / focused
client.onMessage((payload) => {
  console.log('Foreground message:', payload);
});

// Background — user clicked a push notification (legacy; prefer onNotificationClick)
client.onBackgroundMessage((payload) => {
  console.log('Notification clicked:', payload);
});

// Silent — no visible notification, just data
client.onSilentMessage((data) => {
  console.log('Silent data:', data);
});
```

### Unregister a Device

```javascript
await client.unregisterDevice('user-123');
```

### Support and permission

```javascript
import { isSupported, NotificationClient } from 'vibe-message';

if (!isSupported()) {
  // No service worker / PushManager / Notification, or not a secure context (HTTPS or localhost).
}
NotificationClient.isSupported(); // same check, as a static method

client.getPermissionState(); // 'granted' | 'denied' | 'default' | 'unsupported'
await client.requestPermission(); // prompts only while 'default'; does not register the device
```

Ask for permission only after a user gesture; the [soft-ask prompt](#soft-ask-prompt) does this for you. Every `on*` listener method now returns a function that removes the listener. `onMessage`, `onBackgroundMessage` and `onSilentMessage` keep their 1.1 behaviour (calling one again replaces the previous callback); to attach several listeners use `client.addMessageListener('foreground' | 'background' | 'silent', cb)`. `onNotificationClick` accepts any number of listeners. `client.destroy()` detaches everything when you replace a client.

### Subscription refresh

Browsers sometimes rotate a push subscription. Two things keep the device row current:

- The **service worker** (1.2.0+) handles `pushsubscriptionchange`, resubscribes if needed and posts the new subscription to `POST /sdk/refresh-subscription`. The user, topics and properties stay attached.
- The **client** calls `syncSubscription()` on start (unless `autoSync: false`). It compares the browser's current endpoint with the one stored at registration and reports a change.

```javascript
const updated = await client.syncSubscription(); // true when the gateway was updated
```

### Login and logout

`login` registers the browser for a user and, when a different user was signed in on this browser before, removes that user's device row first. `logout` unregisters this browser and clears the stored user.

```javascript
await client.login('user-123'); // same options as registerDevice, minus externalUserId
client.getExternalUserId(); // 'user-123'

await client.logout(); // on sign-out
```

The user id and endpoint are kept in `localStorage` under `vibe-message:<appId>`, so topic, property and mute calls work after a reload without passing the user again.

### Click handling

The 1.2.0 service worker reports clicks (and action buttons) back to the page and to the gateway (`clickedAt`, `clickedAction` in the delivery logs). Dismissals are tracked too.

```javascript
client.onNotificationClick(({ action, url, payload, notificationLogId }) => {
  // action: the button id, or undefined when the notification body was clicked
  if (action === 'reply') openReplyBox(payload.data);
  else router.push(new URL(url).pathname);
});
```

### Topics

Subscribe the current device to named topics (1-64 chars of `A-Z a-z 0-9 _ . ~ % -`, up to 100 per device), then target them from the server.

```javascript
await client.subscribeToTopic('offers');
await client.subscribeToTopic(['product-updates', 'tips']);
await client.unsubscribeFromTopic('tips');
const topics = await client.getTopics(); // ['offers', 'product-updates']
```

Topic, property and mute calls apply to this browser's device when its subscription is known, otherwise to every device of the user. They need a known user (from `registerDevice` / `login`) and throw a clear `Error` otherwise. Each takes an optional last argument `{ externalUserId?, allDevices? }` to name the user or apply to all of their devices:

```javascript
await client.subscribeToTopic('offers', { allDevices: true });
```

### Properties

Key-value attributes on the device (up to 50 keys; strings up to 256 chars, numbers or booleans) for targeting.

```javascript
await client.setProperties({ plan: 'pro', locale: 'en-IN', beta: true }); // merges
await client.setProperties({ plan: 'pro' }, { replace: true }); // replaces all properties
await client.clearProperties(['beta']); // removes keys
```

### Mute

Pause pushes to this device. Muted devices are skipped (logged as `SKIPPED`, reason `DEVICE_MUTED`). At most 30 days ahead.

```javascript
await client.mute(8); // hours
await client.mute(new Date('2026-12-31T09:00:00Z')); // or until a date
await client.unmute();
```

---

## Server SDK (Backend — Node.js)

Use the **App ID** and **Secret Key** obtained from Step 2. Needs a global `fetch` (Node 18+, Bun, Deno, edge runtimes).

### Initialize

```javascript
import { initServerClient } from 'vibe-message';

const server = initServerClient({
  appId: 'your-app-id',
  secretKey: 'your-secret-key',
  // baseUrl: 'https://vibemessage.sailorlabs.in/api'  ← default
});
```

### Send a Push Notification

```javascript
const { notificationId } = await server.notification({
  notificationData: {
    title: 'Hello!',
    body: 'You have a new message.',
    icon: '/icon.png',
    click_action: 'https://your-app.com/messages',
    data: { messageId: '42', channel: 'general' }, // object or JSON string
  },
  externalUsers: ['user-123', 'user-456'], // omit to broadcast
  scheduledAt: '2026-05-25T14:30:00Z', // optional, ISO-8601 string or Date
});
```

### Send a Silent Notification

Silent notifications carry data without showing a visible push — useful for background syncing:

```javascript
await server.silentNotification({
  data: { action: 'SYNC_MESSAGES', conversationId: '99' },
  externalUsers: ['user-123'],
});
```

Failed requests reject with an `Error` carrying `code` (the server's `errorCode`, e.g. `push.batch-too-large`) and `status` (HTTP status, `0` when the server was unreachable).

### Rich notifications

```javascript
await server.notification({
  notificationData: {
    title: 'Priya commented on your post',
    body: '"This is exactly what I needed!"',
    icon: '/icons/comment-192.png',
    image: 'https://your-app.com/og/post-381.png',
    badge: '/icons/badge-96.png', // monochrome status-bar icon (Android)
    click_action: '/posts/381',
    actions: [
      { action: 'reply', title: 'Reply', url: '/posts/381#reply' },
      { action: 'like', title: 'Like' },
    ], // up to 2; ids 1-64 chars of [A-Za-z0-9_.:-]
    tag: 'post-381', // a newer push with the same tag replaces this one
    renotify: true, // ...and still alerts the user
    requireInteraction: false, // keep it on screen until the user acts (desktop)
    vibrate: [100, 50, 100],
    timestamp: Date.now(),
    lang: 'en',
    dir: 'auto',
  },
  externalUsers: ['user-123'],
});
```

Without a `tag`, the service worker keeps its default behaviour. Browsers decide which fields they show (Safari shows no actions or images, for example).

### Targeting

`externalUsers`, `topics` and `properties` combine with **AND**. Inside each, any value matches; an array property value means "any of".

```javascript
await server.notification({
  notificationData: { title: 'Spring sale: 30% off Pro' },
  topics: ['offers'],
  properties: { plan: ['free', 'trial'], locale: 'en-IN' },
});
```

### Delivery options

```javascript
await server.notification({
  notificationData: { title: 'Your driver is 2 minutes away' },
  externalUsers: ['user-123'],
  ttl: 300, // seconds the push service keeps it for an offline device (max 2419200)
  urgency: 'high', // 'very-low' | 'low' | 'normal' | 'high'
  collapseKey: 'driver-eta', // a newer undelivered push with this key replaces the older one
});
```

`urgency: 'high'` also bypasses the app's [quiet hours and frequency cap](#quiet-hours-and-frequency-cap).

### Idempotency

Pass an `idempotencyKey` to make retries safe. The same key within 24 hours returns the first result instead of sending again.

```javascript
await server.notification({
  notificationData: { title: 'Payment received' },
  externalUsers: ['user-123'],
  idempotencyKey: `payment-${payment.id}`,
});
```

### Batch, status and cancel

```javascript
// Up to 100 messages per call; one bad message does not fail the others.
const results = await server.sendEach([
  { notificationData: { title: 'Hi Asha' }, externalUsers: ['asha'] },
  { notificationData: { title: 'Hi Ben' }, externalUsers: ['ben'], urgency: 'low' },
  { silentData: { type: 'REFRESH' }, topics: ['dashboard'] },
]);
// [{ index: 0, success: true, notificationId: 51 }, { index: 1, success: false, errorCode, message }, ...]

const status = await server.getNotification(51, { includeLogs: true });
// { status: 'scheduled' | 'pending' | 'dispatched' | 'cancelled', scheduledAt, dispatchedAt, cancelledAt, stats, logs }

const stats = await server.getDeliveryStats(51);
// { total, pending, sent, delivered, failed, skipped, clicked, dismissed }

await server.cancelScheduled(52); // only scheduled pushes that were not sent yet
// otherwise rejects with code 'notification.not-cancellable'
```

### Quiet hours and frequency cap

Both are per-app settings in the dashboard (app overview → delivery settings), not SDK options:

- **Quiet hours** (`HH:MM`–`HH:MM`, may wrap midnight) are checked in each **device's own time zone**. A push that falls inside them is held and delivered when the quiet hours end.
- **Frequency cap** (1-100 pushes per device per local day). Pushes over the cap are logged as `SKIPPED` with reason `FREQUENCY_CAPPED`.

Pushes sent with `urgency: 'high'` ignore both.

---

## In-app inbox

Every visible push is also kept as an inbox item per user, so you can show a notification center even for users who blocked push or were offline.

Reading a user's inbox needs a **user hash**: an HMAC-SHA256 of the user id keyed with your secret key. Compute it **on your server**, after you have authenticated the user, and hand it to the page. The browser only has the public key, which anyone can read from your site; without the hash, anyone who knows (or guesses) a user id could read that user's notifications. The secret key never leaves your server.

```javascript
// Server (e.g. in your session or /me endpoint)
const userHash = server.createUserHash(user.id);
```

```javascript
// Browser
const { items, unreadCount } = await client.getInbox({ userHash, limit: 20 });
const older = await client.getInbox({ userHash, before: items[items.length - 1].notificationId });
await client.markInboxRead({ userHash, notificationIds: [items[0].notificationId] });
await client.markInboxRead({ userHash }); // all

// Or a ready-made bell with an unread badge and a dropdown list:
const unmount = client.mountInbox(document.getElementById('bell'), { userHash });
```

A wrong hash rejects with `inbox.invalid-user-hash`.

---

## UI widgets

Framework-free, dependency-free widgets (plain DOM, `vm-` CSS classes, light/dark via `theme` or `prefers-color-scheme`, keyboard accessible). They are safe to import during SSR.

### Soft-ask prompt

A friendly banner shown before the browser's permission prompt, so a "not now" does not burn the one-time native prompt. It is not shown when permission is already granted or denied, or within `askAgainAfterDays` of a "Later".

```javascript
const result = await client.showSoftAsk({
  title: 'Get order updates?',
  message: 'We only send shipping and delivery updates.',
  externalUserId: 'user-123', // also registers the device on "Allow"
  askAgainAfterDays: 7,
});
// 'granted' | 'denied' | 'later' | 'dismissed' | 'unsupported'
```

### Preference center

Topic toggles plus "Pause for 1 h / 8 h / 24 h" buttons (uses `mute`):

```javascript
const unmount = client.mountPreferenceCenter(document.getElementById('prefs'), {
  categories: [
    { topic: 'product-updates', label: 'Product updates', defaultOn: true },
    { topic: 'offers', label: 'Offers', description: 'At most one a week' },
    { topic: 'tips', label: 'Tips' },
  ],
  onChange: (topics) => console.log('Subscribed to', topics),
});
```

### Foreground toasts

```javascript
initNotificationClient({ appId, publicKey, foregroundToasts: true });
// or { position: 'bottom-right', duration: 6000, theme: 'dark' }
```

`onMessage` callbacks still run. Clicking a toast opens its `click_action`.

### iOS install guide

On iPhone and iPad, Safari only allows web push for sites added to the Home Screen (iOS 16.4+).

```javascript
import { getInstallState } from 'vibe-message'; // also client.getInstallState()

const { platform, standalone, needsInstallForPush } = getInstallState();
if (needsInstallForPush) client.showInstallGuide({ title: 'Add to Home Screen for alerts' });
```

Your site needs a web app manifest with `display: 'standalone'` for this to work.

---

## React (`vibe-message/react`)

React 17+ is an optional peer dependency; the root `vibe-message` import never loads React. The provider creates one client in an effect, so nothing runs during server rendering (in Next.js, use these in a `'use client'` component).

```tsx
import {
  VibeProvider,
  useVibe,
  usePushPermission,
  usePushSubscription,
  useTopics,
  useNotificationClick,
  useForegroundMessage,
  VibeSoftAsk,
  VibePreferenceCenter,
  VibeInbox,
} from 'vibe-message/react';

export function Root() {
  return (
    <VibeProvider appId="app_xxx" publicKey="pk_xxx" serviceWorkerPath="/push-sw.js">
      <App />
    </VibeProvider>
  );
}

function PushSettings({ userId, userHash }: { userId: string; userHash: string }) {
  const { client, ready } = useVibe(); // client is null until mounted in the browser
  const { state, request } = usePushPermission(); // state: 'granted' | 'denied' | 'default' | 'unsupported'
  const { subscribed, subscribe, unsubscribe, loading } = usePushSubscription();
  const { topics, subscribe: follow, unsubscribe: unfollow } = useTopics();

  useNotificationClick(({ action, url }) => console.log('clicked', action, url));
  useForegroundMessage((payload) => console.log('foreground', payload.title));

  return (
    <>
      <VibeSoftAsk when={!!userId} externalUserId={userId} onResult={(r) => console.log(r)} />
      {subscribed ? (
        <button disabled={loading} onClick={() => unsubscribe()}>
          Turn off notifications
        </button>
      ) : (
        <button disabled={loading} onClick={() => subscribe(userId)}>
          Turn on notifications
        </button>
      )}
      <VibePreferenceCenter
        categories={[
          { topic: 'offers', label: 'Offers' },
          { topic: 'tips', label: 'Tips' },
        ]}
      />
      <VibeInbox userHash={userHash} />
    </>
  );
}
```

| Export                                                  | What it gives you                                                                                              |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `VibeProvider`                                          | Every `initNotificationClient` option, plus `client?` (reuse one), `serviceWorkerPath?`, `serviceWorkerScope?` |
| `useVibe()`                                             | `{ client, ready }`                                                                                            |
| `usePushPermission()`                                   | `{ state, ready, request }`                                                                                    |
| `usePushSubscription()`                                 | `{ subscribed, externalUserId, subscribe(userId), unsubscribe(), loading, error }` (uses `login` / `logout`)   |
| `useTopics()`                                           | `{ topics, subscribe, unsubscribe, refresh, loading, error }`                                                  |
| `useNotificationClick(cb)` / `useForegroundMessage(cb)` | Subscribe to clicks / foreground pushes for the component's lifetime                                           |
| `<VibeSoftAsk>`                                         | Soft-ask options plus `when?` and `onResult?`; renders nothing itself                                          |
| `<VibePreferenceCenter>` / `<VibeInbox>`                | The widgets, with `className`, `style` and `id`                                                                |

---

## CLI

```bash
npx vibe-message init [--dir public] [--force]   # write push-sw.js (auto-detects public/, out/, dist/, static/)
npx vibe-message test --user user-123 [--title "Hi"] [--body "..."] [--url /inbox]
                      [--app-id app_xxx] [--secret-key sk_xxx] [--base-url https://.../api]
npx vibe-message doctor [--dir public] [--base-url https://.../api]
npx vibe-message --help | --version
```

- `test` sends one push through `POST /push/send`. Credentials can come from `VIBE_APP_ID`, `VIBE_SECRET_KEY` and `VIBE_BASE_URL`.
- `doctor` checks that `push-sw.js` exists and is the current version, that the gateway answers `GET /sdk/vapid-public-key`, and reminds you that push needs HTTPS (or `localhost`).
- `init` refuses to overwrite a `push-sw.js` you changed unless you pass `--force`.

---

## Upgrading from 1.1

1. `npm install vibe-message@latest`
2. Re-run `npx vibe-message init --force` to get the 1.2.0 service worker (click and dismiss tracking, action buttons, rich fields, subscription refresh). Re-apply any edits you made to the old file. `npx vibe-message doctor` tells you if the file is out of date.
3. That's it. Every 1.1 call keeps working unchanged (`registerDevice`, `unregisterDevice`, `onMessage`, `onBackgroundMessage`, `onSilentMessage`, `notification({ notificationData, externalUsers, scheduledAt })`, `silentNotification`). The gateway still accepts requests from older SDKs and older service workers; they simply don't get the new features.

The server methods now resolve with a typed `SendResult` and reject with an `Error` that has `code` and `status`.

---

## API Reference

### Client SDK

| Method                                                                                | Description                                                                                   |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `initNotificationClient(options)`                                                     | Create a client. `appId`, `publicKey`, `baseUrl?`, `debug?`, `autoSync?`, `foregroundToasts?` |
| `isSupported()` / `NotificationClient.isSupported()`                                  | Whether this browser can receive web push                                                     |
| `client.getPermissionState()` / `client.requestPermission()`                          | Read or ask for permission: `'granted'`, `'denied'`, `'default'` or `'unsupported'`           |
| `client.registerDevice(options)`                                                      | Register for push. `externalUserId`, `serviceWorkerPath?`, `serviceWorkerScope?`              |
| `client.unregisterDevice(userId)`                                                     | Unregister a device by external user id                                                       |
| `client.login(userId, options?)` / `client.logout()` / `client.getExternalUserId()`   | Switch users on this browser                                                                  |
| `client.syncSubscription()`                                                           | Report a rotated subscription; resolves `true` when updated                                   |
| `client.onMessage(cb)` / `onBackgroundMessage(cb)` / `onSilentMessage(cb)`            | Foreground, legacy click and silent handlers                                                  |
| `client.onNotificationClick(cb)`                                                      | Click handler with `{ action, url, payload, notificationLogId }`                              |
| `client.subscribeToTopic(t)` / `unsubscribeFromTopic(t)` / `getTopics()`              | Topic subscriptions (string or string[])                                                      |
| `client.setProperties(props)` / `clearProperties(keys)`                               | Device properties for targeting                                                               |
| `client.mute(hoursOrDate)` / `unmute()`                                               | Pause pushes to this device                                                                   |
| `client.getInbox(query)` / `markInboxRead(options)`                                   | In-app inbox (needs a server-made `userHash`)                                                 |
| `client.showSoftAsk(options)`                                                         | Pre-permission prompt                                                                         |
| `client.mountPreferenceCenter(el, options)` / `mountInbox(el, options)`               | Mount widgets; return an unmount function                                                     |
| `getInstallState()` / `client.getInstallState()` / `client.showInstallGuide(options)` | iOS Home Screen detection and guide                                                           |

### Server SDK

| Method                                         | Description                                                                                                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `initServerClient(options)`                    | Create a server instance. `appId`, `secretKey`, `baseUrl?`                                                                                             |
| `server.notification(options)`                 | Send a push. `notificationData` plus `externalUsers?`, `topics?`, `properties?`, `scheduledAt?`, `ttl?`, `urgency?`, `collapseKey?`, `idempotencyKey?` |
| `server.silentNotification(options)`           | Send a silent data payload. `data` plus the same options                                                                                               |
| `server.sendEach(messages)`                    | Up to 100 messages, one result each                                                                                                                    |
| `server.getNotification(id, { includeLogs? })` | Status, stats and optional per-device logs                                                                                                             |
| `server.getDeliveryStats(id)`                  | Delivery counters only                                                                                                                                 |
| `server.cancelScheduled(id)`                   | Cancel a scheduled push that was not sent yet                                                                                                          |
| `server.createUserHash(userId)`                | HMAC for the in-app inbox (server only)                                                                                                                |

---

## Features

- 🚀 **Lightweight** — one runtime dependency (`crypto-js`), no UI framework required
- 🔒 **Secure** — VAPID authentication, encrypted payloads, server-signed inbox access
- 🎯 **Targeting** — users, topics and device properties, combined
- 🖼️ **Rich notifications** — action buttons, images, badges, tags, click and dismiss tracking
- ⏱️ **Delivery control** — scheduling, TTL, urgency, collapse keys, quiet hours, frequency caps, idempotency
- 📥 **In-app inbox** — a notification center that works even without push permission
- 🧩 **Widgets** — soft-ask, preference center, toasts, iOS install guide, React bindings
- 🤫 **Silent push** — send data payloads without disturbing the user
- 🧪 **CLI** — `init`, `test` and `doctor`
- 🏷️ **Type-safe** — full TypeScript support, generic `data` types

## Browser Support

| Browser     | Version                    |
| ----------- | -------------------------- |
| Chrome/Edge | 50+                        |
| Firefox     | 44+                        |
| Safari      | 16+ (macOS 13+, iOS 16.4+) |
| Opera       | 37+                        |

On iOS and iPadOS, push only works after the site is added to the Home Screen (see the [install guide](#ios-install-guide)).

## Self-Hosted Servers

If you run a self-hosted Vibe Message server, pass its API root as `baseUrl`, including the `/api` path, to both clients:

```javascript
initNotificationClient({ appId, publicKey, baseUrl: 'https://push.your-company.com/api' });
initServerClient({ appId, secretKey, baseUrl: 'https://push.your-company.com/api' });
```

The service worker created by `npx vibe-message init` receives the same `baseUrl` (and the `appId`) automatically.

---

## Developing the SDK

The SDK source lives in the [vibe-message monorepo](https://github.com/sailorlabs-in/vibe-message) at `libs/sdk` (Nx project and npm package `vibe-message`). The dashboard (`apps/frontend`) and the demo (`apps/notification-demo`) consume it as a workspace package.

```bash
npm install                    # from the repo root
npx nx build vibe-message      # rollup build into libs/sdk/dist
```

- `src/client.ts`: browser client; `src/serverClient.ts`: Node.js client; `src/ui/`: widgets; `src/react/`: the `vibe-message/react` subpath; `src/utils/crypto.ts`: AES payload encryption; `bin/vibe-message.js`: the CLI; `bin/sw-template.js`: the service-worker template.
- The routes the SDK calls and their payloads are a contract: older published versions must keep working.
- Bump `version` in `libs/sdk/package.json` for any change to the public API or the request payloads, and update this README (it is the npm page). Pushing the version bump to `main` publishes to npm automatically via `.github/workflows/publish-sdk.yml` (Trusted Publishing).

## License

MIT
