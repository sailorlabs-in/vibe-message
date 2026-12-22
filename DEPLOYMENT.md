# Vibe Message Deployment Guide

This guide deploys Vibe Message to a local or test machine with Docker and Kubernetes (KIND). Self-hosted customers should follow [`SELF_HOSTING.md`](./SELF_HOSTING.md) instead.

The stack has four workloads (namespace `message-app`):

| Deployment | Image            | Dockerfile                          | Notes                                                                  |
| ---------- | ---------------- | ----------------------------------- | ---------------------------------------------------------------------- |
| `backend`  | `local/server`   | `apps/gateway/Dockerfile`           | `@vibe-message/gateway`, port 3300 in the cluster, exposed at `/api`   |
| `worker`   | `local/worker`   | `apps/worker-service/Dockerfile`    | `@vibe-message/worker-service`, in-cluster only, `GET /health` on 3201 |
| `frontend` | `local/frontend` | `apps/frontend/Dockerfile`          | React dashboard at `/`                                                 |
| `demo`     | `local/demo`     | `apps/notification-demo/Dockerfile` | Next.js demo at `/demo-app`                                            |

The gateway and the worker share `backend-secret` (built from the root `.env`) and `backend-config`. The `/api` ingress (`k8s/ingress-api.yaml`) strips the `/api` prefix, which is why the gateway uses no global prefix when `NODE_ENV=production`.

---

## Prerequisites

1. **Docker** running (Docker Desktop or the daemon).
2. **KIND** and **kubectl** on your `PATH`.
3. **PostgreSQL** and **Redis** reachable from the machine (for example `docker compose up -d postgres redis`).

---

## Step 1: Configure Environment Variables

1. Copy `.env.example` (repo root) to `.env` at the repo root. One file configures the gateway and the worker.
2. Set at least `DATABASE_URL`, `REDIS_*`, `JWT_SECRET`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (`npx web-push generate-vapid-keys`), `VAPID_SUBJECT`, `FRONTEND_URL`, `ALLOWED_ORIGINS` and, for email, `SMTP_*`.
   - The deploy script replaces `localhost` / `127.0.0.1` with your host IP before creating the Kubernetes secret, so pods can reach a database on your machine.
3. Keep `DB_SYNCHRONIZE=false`. The schema is created and upgraded by TypeORM migrations when the gateway or worker boots (the baseline migration leaves existing databases untouched). No manual database setup is needed.

---

## Step 2: First-Time Deployment

From the repo root:

```bash
./deploy-vibe.sh
```

It creates the KIND cluster (`kind-config.yaml`), installs the NGINX ingress controller, creates `backend-secret` and `backend-config` from `.env`, builds the four images, loads them into KIND and applies the manifests in `k8s/` (backend, worker, frontend, demo, ingresses).

When it finishes:

- **Frontend**: `http://localhost:3400/`
- **Backend API**: `http://localhost:3400/api/` (Swagger: `http://localhost:3400/api/docs` if routed, basic auth `SWAGGER_USER` / `SWAGGER_PASS`)
- **Demo**: `http://localhost:3400/demo-app/`

Watch the pods with `kubectl get pods -n message-app -w`.

### Default admin

The super admin is created on first boot from `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` in `.env`. Change the password after the first login.

---

## Updating Specific Components

Rebuild and redeploy only what changed:

```bash
./update-component.sh frontend
./update-component.sh backend   # gateway; also refreshes backend-secret / backend-config from .env
./update-component.sh worker    # worker-service; also refreshes the shared secret / config
./update-component.sh demo
```

The script also accepts `frontend-new`, `backend-new`, `worker-new` and `demo-new` (see the script header).

> **The worker is not optional.** Without it, pushes stay queued, no email is sent, scheduled pushes, drip campaigns and HTTP cron jobs never run, and old notifications are never cleaned up. Run exactly one set of repeatable jobs per Redis: multiple worker replicas are safe (BullMQ schedules each tick once), but do not point two separate environments at the same Redis.

---

## Docker Compose (single host)

`docker-compose.yml` at the repo root runs the gateway (`vibe-message-server`, host port `${PORT:-5000}`), the worker (`vibe-message-worker`), Postgres and Redis in **self-hosted mode** with values from the root `.env`:

```bash
docker compose up -d --build
```

Because it sets `IS_SELF_HOSTED=true`, it needs a valid `ENTERPRISE_KEY` (see `SELF_HOSTING.md`).
