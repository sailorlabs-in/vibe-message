# @vibe-message/notification-demo

A Next.js demo for trying Vibe Message push notifications with your own app credentials. It is served at `/demo-app` in the cloud ([vibemessage.sailorlabs.in/demo-app](https://vibemessage.sailorlabs.in/demo-app)). Architecture rules: [`AGENTS.md`](../../AGENTS.md).

- **Stack**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, GSAP, react-hot-toast, the `vibe-message` SDK (workspace package `libs/sdk`).
- **Port**: 3202, under the `basePath` `/demo-app` (`http://localhost:3202/demo-app`).
- **Look**: the dashboard's "Dispatch" design ([`apps/frontend/DESIGN.md`](../frontend/DESIGN.md)): same colour tokens (mirrored as Tailwind 4 `@theme` tokens in `app/globals.css`), Geist / Instrument Serif / Geist Mono / Caveat fonts, light and dark themes (system default, toggle in the header), the same logo (`app/icon.svg`, `public/logo.svg`).

## Run

From the repo root (`npm install` once):

```bash
npx nx serve @vibe-message/notification-demo   # http://localhost:3202/demo-app
npx nx build @vibe-message/notification-demo
```

You need a running gateway and worker and an app created in the dashboard. `NEXT_PUBLIC_API_URL` (in `apps/notification-demo/.env`) pre-fills the gateway URL; without it the field starts at `http://localhost:3000`.

## The page

One page, four steps on the left and a live panel on the right. Each step shows its status and a copyable snippet of the exact SDK call it makes, filled in with your values.

1. **Connect your app**: gateway URL (`/api` is appended when missing), **App ID**, **Public key** (browser SDK), **Secret key** (server SDK, demo only), your user id (generated on first visit) and another user id. **Save settings** keeps them in `localStorage` (`fcm-demo-config`).
2. **Allow notifications**: shows the permission (not asked, allowed, blocked, not supported) and asks with `Notification.requestPermission()`. Blocked, insecure-page and unsupported-browser cases explain how to fix them.
3. **Register this browser**: `initNotificationClient(...)`, then `onMessage`, `onBackgroundMessage`, `onSilentMessage` and `client.registerDevice({ externalUserId, serviceWorkerPath: '/demo-app/push-sw.js', serviceWorkerScope: '/demo-app/' })`. Shows the subscription (endpoint, keys). **Register again**, **Remove subscription** (unsubscribes in the browser only) and **Unregister device** (`client.unregisterDevice(userId)`). A subscription left from an earlier visit is detected.
4. **Send a notification**: to this browser or to the other user id with `initServerClient(...).notification(...)`, with a live preview card. A push to this browser is matched to its arrival and shows how long it took.

The **This browser** panel shows permission, subscription and user id, and every message the SDK hands to the page (with the callback that fired). A push that arrives while the tab is visible also shows as an in-app toast; in the background it is a system notification. **Activity** logs every call and callback. Errors keep the raw message and add the likely cause and fix.

Cross-user test: open two browsers, register `user-1` and `user-2`, then send from one to the other.

> The demo runs the server SDK in the browser so you can try everything from one page. Never do that in a real app: the secret key belongs on your backend only.

## How it works

- `initNotificationClient({ appId, publicKey, baseUrl })` fetches the VAPID key (`GET /sdk/vapid-public-key`), subscribes through `PushManager` and posts the encrypted registration to `POST /sdk/register-device`.
- `initServerClient({ appId, secretKey, baseUrl })` posts `{ appId, payload }` (AES-encrypted with the secret key) to `POST /push/send`.
- The service worker (`public/push-sw.js`) shows the push, or hands it to the visible page, and reports delivery to `POST /sdk/track`.

## Project structure

```
notification-demo/
├── app/
│   ├── page.tsx          # server component: header, intro, <PushDemo />, footer
│   ├── layout.tsx        # fonts, metadata, no-flash theme script
│   ├── globals.css       # Dispatch tokens (Tailwind 4 @theme), light/dark
│   ├── icon.svg          # favicon (the Vibe Message logo)
│   ├── _components/      # UI: steps, device panel, activity log, code block, notification card, primitives
│   └── _lib/             # use-push-demo (state + every SDK call), snippets, error hints, highlighter, storage
├── lib/                  # Solar icon set (notification icon)
├── public/push-sw.js     # service worker (same template as `npx vibe-message init`)
├── public/icon.png       # notification icon used in the push payload
├── next.config.ts        # basePath /demo-app
└── Dockerfile
```

## Troubleshooting

- **No notification**: check the browser permission, that the gateway **and** worker are running, and that the app id and keys belong to the same app.
- **Service worker issues**: DevTools → Application → Service Workers → Unregister, then hard refresh. Service workers need HTTPS outside `localhost`.
- **403 `app is not activated`**: the app is deactivated in the dashboard.

## License

MIT
