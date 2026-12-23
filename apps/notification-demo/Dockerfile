# ============================================================
# @vibe-message/notification-demo — Next.js demo of the vibe-message SDK.
#
#   docker build -f apps/notification-demo/Dockerfile -t vibe-message-demo .
#
# Build context: the repository root. NEXT_PUBLIC_* values come from
# apps/notification-demo/.env at build time.
# ============================================================

# ============================================================
# Stage 1: deps — install from the root workspace lock file
# ============================================================
FROM node:24-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./

# npm ci requires ALL workspace member package.json files to be present,
# because the root package.json declares
# workspaces: ["apps/*", "libs/*", "libs/modules/*", "libs/persistence/*"]
COPY apps/frontend/package.json              ./apps/frontend/package.json
COPY apps/gateway/package.json               ./apps/gateway/package.json
COPY apps/notification-demo/package.json     ./apps/notification-demo/package.json
COPY apps/worker-service/package.json        ./apps/worker-service/package.json
COPY libs/common/package.json                ./libs/common/package.json
COPY libs/config/package.json                ./libs/config/package.json
COPY libs/logger/package.json                ./libs/logger/package.json
COPY libs/sdk/package.json                   ./libs/sdk/package.json
COPY libs/shared-constants/package.json      ./libs/shared-constants/package.json
COPY libs/modules/queues/package.json        ./libs/modules/queues/package.json
COPY libs/modules/redis/package.json         ./libs/modules/redis/package.json
COPY libs/modules/web-push/package.json      ./libs/modules/web-push/package.json
COPY libs/persistence/database/package.json  ./libs/persistence/database/package.json

# bcrypt ships a native binding fetched by its install script.
# package-lock.json can omit Linux optional deps for @tailwindcss/oxide when
# regenerated on Windows/macOS, so ensure the musl binary is present on Alpine.
RUN npm ci --ignore-scripts \
  && if [ -d node_modules/bcrypt ]; then npm rebuild bcrypt; fi \
  && OXIDE_VER="$(node -p "require('./node_modules/@tailwindcss/oxide/package.json').version")" \
  && case "$(uname -m)" in x86_64) ARCH=x64 ;; aarch64) ARCH=arm64 ;; *) ARCH="$(uname -m)" ;; esac \
  && OXIDE_PKG="@tailwindcss/oxide-linux-${ARCH}-musl" \
  && if [ ! -d "node_modules/${OXIDE_PKG}" ]; then \
       npm install --no-save --ignore-scripts --no-audit --no-fund "${OXIDE_PKG}@${OXIDE_VER}"; \
     fi

# ============================================================
# Stage 2: builder — compile via Nx (the SDK lib first through ^build)
# ============================================================
FROM node:24-alpine AS builder
WORKDIR /app
ENV NX_DAEMON=false NX_NO_CLOUD=true NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app ./
COPY . .
RUN npx nx build @vibe-message/notification-demo --skip-sync \
  && mkdir -p apps/notification-demo/node_modules

# ============================================================
# Stage 3: runner — next start (devDependencies kept: next.config.ts
# needs TypeScript at runtime)
# ============================================================
FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/libs ./libs
COPY --from=builder /app/apps/notification-demo/package.json ./apps/notification-demo/package.json
COPY --from=builder /app/apps/notification-demo/node_modules ./apps/notification-demo/node_modules
COPY --from=builder /app/apps/notification-demo/.next ./apps/notification-demo/.next
COPY --from=builder /app/apps/notification-demo/public ./apps/notification-demo/public
COPY --from=builder /app/apps/notification-demo/next.config.ts ./apps/notification-demo/next.config.ts

EXPOSE 3000

WORKDIR /app/apps/notification-demo
# package.json's `start` binds port 3202 for local dev; the container and k8s
# Service/Ingress/probes expect port 3000.
CMD ["/app/node_modules/.bin/next", "start", "-p", "3000"]
