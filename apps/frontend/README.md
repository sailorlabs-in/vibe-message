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
| `VITE_API_URL`                               | API base URL: an absolute URL, or `/api` (default) to use the same origin                                    |
| `VITE_BACKEND_URL`                           | Dev proxy target for `/api` when `VITE_API_URL` is not absolute (default `http://localhost:3201`)            |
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
- Auth: the JWT from `/auth/login` is stored in `localStorage` (`token`) and sent as `Authorization: Bearer`; a 401 signs the user out.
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
