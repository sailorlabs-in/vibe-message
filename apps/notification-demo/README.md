# @vibe-message/notification-demo

A Next.js demo for trying Vibe Message push notifications with your own app credentials. It is served at `/demo-app` in the cloud ([vibemessage.sailorlabs.in/demo-app](https://vibemessage.sailorlabs.in/demo-app)). Architecture rules: [`AGENTS.md`](../../AGENTS.md).

- **Stack**: Next.js 16, React 19, TypeScript, Tailwind CSS 4, react-hot-toast, the `vibe-message` SDK (workspace package `libs/sdk`).
- **Port**: 3202, under the `basePath` `/demo-app` (`http://localhost:3202/demo-app`).

## Run

From the repo root (`npm install` once):

```bash
npx nx serve @vibe-message/notification-demo   # http://localhost:3202/demo-app
npx nx build @vibe-message/notification-demo
```

You need a running gateway and worker and an app created in the dashboard.

## Usage

1. **Configure**: enter the gateway base URL (`/api` is appended when missing, e.g. `http://localhost:3200`), the **App ID**, the **Public Key** (browser SDK), the **Secret Key** (server SDK, demo only), your user id and another user id. The configuration is kept in `localStorage`.
2. **Register device**: asks for notification permission, registers the service worker `public/push-sw.js` and calls `client.registerDevice({ externalUserId })`.
3. **Send**: push to yourself or to the other user id with `initServerClient(...).notification(...)`, or show a local in-app notification with the browser Notification API.
4. **Cross-user test**: open two browsers, register `user-1` and `user-2`, then send from one to the other.

> The demo runs the server SDK in the browser so you can try everything from one page. Never do that in a real app: the secret key belongs on your backend only.

## How it works

- `initNotificationClient({ appId, publicKey, baseUrl })` fetches the VAPID key (`GET /sdk/vapid-public-key`), subscribes through `PushManager` and posts the encrypted registration to `POST /sdk/register-device`.
- `initServerClient({ appId, secretKey, baseUrl })` posts `{ appId, payload }` (AES-encrypted with the secret key) to `POST /push/send`.
- The service worker shows the push and reports delivery to `POST /sdk/track`.

## Project structure

```
notification-demo/
├── app/
│   ├── page.tsx        # demo page: configuration, registration, sending, activity log
│   ├── layout.tsx
│   └── globals.css
├── lib/                # icons
├── public/push-sw.js   # service worker (same template as `npx vibe-message init`)
├── next.config.ts      # basePath /demo-app
└── Dockerfile
```

## Troubleshooting

- **No notification**: check the browser permission, that the gateway **and** worker are running, and that the app id and keys belong to the same app.
- **Service worker issues**: DevTools → Application → Service Workers → Unregister, then hard refresh. Service workers need HTTPS outside `localhost`.
- **403 `app is not activated`**: the app is deactivated in the dashboard.

## License

MIT
