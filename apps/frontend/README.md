# @vibe-message/frontend

The Vibe Message web app: the public landing and documentation pages, sign-up and login, the developer dashboard and the super-admin console. Architecture rules: [`AGENTS.md`](../../AGENTS.md).

- **Stack**: Vite 5, React 18, TypeScript, Redux Toolkit, React Router 6, Tailwind CSS 3, Axios, react-hot-toast.
- **Port**: 3200 in development.
- **Push**: uses the `vibe-message` workspace SDK (`libs/sdk`) to register the signed-in user's browser on the internal notifications app.

## Run

From the repo root:

```bash
npx nx serve @vibe-message/frontend    # Vite dev server on http://localhost:3200
npx nx build @vibe-message/frontend    # production build into apps/frontend/dist
```

In development Vite proxies `/api` to the gateway, so run the gateway (and worker) too.

### Environment

| Variable                                     | Purpose                                                                                                      |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `VITE_API_URL`                               | API base URL: an absolute URL (used everywhere), or `/api` (default) for the console's own origin            |
| `VITE_BACKEND_URL`                           | Gateway the browser calls in dev mode as `<VITE_BACKEND_URL>/api` (default `http://localhost:3201`)          |
| `VITE_ADMIN_APP_ID`, `VITE_ADMIN_PUBLIC_KEY` | Fallback credentials of the internal notifications app (normally fetched from `GET /api/apps/system/public`) |

In self-hosted mode the gateway serves `apps/frontend/dist` itself.

## Layout

```
src/
├── App.tsx              # routes only
├── main.tsx
├── features/
│   ├── landing/         # /
│   ├── docs/            # /docs
│   ├── legal/           # /license, /terms-of-service
│   ├── auth/            # /login, /signup, /forgot-password, /reset-password, /verify-email, ProtectedRoute
│   ├── dashboard/       # /dashboard
│   ├── apps/            # /apps, /apps/:id (overview, members, subscribers, push, drip, history, scheduled)
│   ├── cron-jobs/       # /cron-jobs
│   ├── profile/         # /profile (account, security, notifications, enterprise, system, danger zone)
│   ├── admin/           # /pending, /super/users
│   └── notifications/   # NotificationContext (browser registration on the internal app)
├── components/          # shared UI (layout, common)
├── context/             # auth, system settings, theme
├── store/               # Redux store and slices (auth, apps, admin, drip)
├── utils/               # API clients, system service, crypto, icons
├── constants/  hooks/  types/  styles/
```

- `@/` maps to `src/`. Use `./x` within a folder and `@/...` everywhere else.
- Auth: the session lives in httpOnly cookies set by the gateway on login and sign-up (`vm_at`, a short-lived access token, and `vm_rt`, the refresh token). The axios instance in `utils/api.ts` sends them with `withCredentials: true`; on a 401 it calls `POST /api/auth/refresh` once and retries, and when that fails it fires `vm:session-expired` so the user is cleared and `ProtectedRoute` sends them to `/login`. Sign-out calls `POST /api/auth/logout`. JavaScript cannot read the cookies, so `localStorage.vm_session` is only a hint that a session exists (it decides whether `/auth/me` is called on boot).
- Passwords (login, sign-up, change and reset password) are never sent in plain text: `utils/passwordEncryption.ts` encrypts them with RSA-OAEP (SHA-256) using the key from `GET /api/crypto/public-key` (WebCrypto, or `node-forge` loaded on demand where `crypto.subtle` is missing, e.g. plain http on a LAN address).
- Errors: show `error.response.data.message`; branch on `error.response.data.errorCode`.
- `/system/public-settings` is AES-encrypted by the gateway and decrypted in `utils/crypto.ts` to decide whether forgot-password and email verification are shown.

## Routes

| Route                                                                       | Access      | Screen                                                                       |
| --------------------------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------- |
| `/`, `/docs`, `/license`, `/terms-of-service`                               | public      | Landing, developer docs, legal                                               |
| `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email` | public      | Auth flows                                                                   |
| `/pending`                                                                  | signed in   | Waiting for approval                                                         |
| `/dashboard`, `/apps`, `/apps/:id`, `/cron-jobs`, `/profile`                | approved    | Dashboard                                                                    |
| `/super/users`                                                              | super admin | User management (approve, ban, warn, limits, roles, enterprise keys, delete) |

## License

See `LICENSE.md` and `TERMS_OF_SERVICE.md`.
