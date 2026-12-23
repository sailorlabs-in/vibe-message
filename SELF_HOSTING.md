# Self-Hosting Guide for Vibe Message

Vibe Message supports unmetered self-hosted deployments for enterprise users and developers who want to run the push notification platform on their own infrastructure.

Self-hosting requires an **Enterprise License Key**. Request one from the **Enterprise** tab of your profile on the main Vibe Message platform; a super admin issues it.

---

## What runs

| Container                        | Image                                                                          | Purpose                                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `vibe-message-selfhosted`        | `sailorlabs/vibe-message-selfhosted` (`apps/gateway/Dockerfile`)               | HTTP API under `/api`, Swagger at `/docs`, and the web console (the built frontend)                  |
| `vibe-message-selfhosted-worker` | `sailorlabs/vibe-message-selfhosted-worker` (`apps/worker-service/Dockerfile`) | Push delivery, scheduled pushes and drip campaigns, HTTP cron jobs, email, nightly retention cleanup |
| `postgres-selfhosted`            | `postgres:16-alpine`                                                           | Database (host port 5433)                                                                            |
| `redis-selfhosted`               | `redis:7-alpine`                                                               | Queues and cache (host port 6380)                                                                    |

Both backend containers must run and share the same configuration. Without the worker nothing is delivered.

In self-hosted mode:

- new sign-ups are approved automatically and have no app or cron-job limits;
- email verification is skipped; forgot-password and verification are hidden until SMTP is configured (env or **Profile → System**);
- licensing endpoints are disabled and hidden from Swagger;
- CORS accepts any origin.

---

## Prerequisites

1. **Docker & Docker Compose** on the host.
2. **Enterprise License Key** (`vibe_ent_...`).
3. **VAPID keys** (`npx web-push generate-vapid-keys`). If you leave them empty a pair is generated on first boot and kept in Redis; set them explicitly so devices keep working if Redis is reset.

---

## Quick Start (All-in-One Compose)

All files are in the `selfhosted/` folder.

### 1. Create the `.env` File

```bash
cd selfhosted
cp .env.sample .env
```

Edit `.env` (the sample documents every key):

```bash
# Gateway port inside the container (published on host port 5001)
PORT=5000

# Enterprise verification (required)
ENTERPRISE_KEY=your_vibe_ent_license_key_here
VIBE_MAIN_SERVER_URL=https://vibemessage.sailorlabs.in/api

# Security
JWT_SECRET=use-a-strong-random-jwt-secret-string
# Serving the console over https? Mark the session cookies Secure.
COOKIE_SECURE=false
# Optional: RSA key pair for passwords in transit (unset = generated once and kept in Redis)
# RSA_PRIVATE_KEY=

# VAPID
VAPID_PUBLIC_KEY=your_vapid_public_key
VAPID_PRIVATE_KEY=your_vapid_private_key
VAPID_SUBJECT=mailto:admin@yourdomain.com

# Initial super admin (created on first boot)
SUPER_ADMIN_EMAIL=admin@yourdomain.com
SUPER_ADMIN_PASSWORD=SelectAStrongAdminPassword123!
SUPER_ADMIN_NAME=Super Admin

# Optional SMTP (can also be set in the console)
# SMTP_HOST=smtp.yourdomain.com
# SMTP_PORT=587
# SMTP_USER=...
# SMTP_PASS=...
# SMTP_FROM=...
```

### 2. Start the Stack

```bash
docker compose up -d
```

- Web console: `http://localhost:5001`
- API: `http://localhost:5001/api` (use this as the SDK `baseUrl`)
- Swagger: `http://localhost:5001/docs`

The database schema is created by migrations on first boot; no manual setup is needed.

---

## Using External Postgres & Redis

Set the connections in `.env`:

```bash
DATABASE_URL=postgresql://your_db_user:your_db_password@your_db_host:5432/your_database_name
REDIS_HOST=your_redis_host
REDIS_PORT=6379
# or REDIS_URL=redis://user:pass@host:6379/0, plus REDIS_PASSWORD / REDIS_TLS as needed
```

Then start only the two backend containers:

```bash
docker compose up -d vibe-message-selfhosted vibe-message-selfhosted-worker
```

Existing databases from older versions (created before migrations) are detected and left as they are.

---

## Connecting Your Apps

Create an app in the console, then point both SDK clients at your server:

```javascript
initNotificationClient({ appId, publicKey, baseUrl: 'https://push.your-company.com/api' });
initServerClient({ appId, secretKey, baseUrl: 'https://push.your-company.com/api' });
```

---

## License Key Verification Flow

When the gateway container boots:

1. It reads `ENTERPRISE_KEY` (missing key: exit code `1`).
2. It calls `GET {VIBE_MAIN_SERVER_URL}/user/verify-license?licenseKey=...` on the main platform.
3. If the key is valid and its owner's account is approved, the server starts and binds to its port.
4. Otherwise (invalid, revoked or rotated key, owner banned, verification server unreachable) it prints an error and exits with code `1`.

> [!TIP]
> If you rotate (shuffle) your Enterprise License Key from the main dashboard, the old key stops working at the next restart. Update `ENTERPRISE_KEY` in `.env` and run `docker compose up -d` to recreate the containers.
