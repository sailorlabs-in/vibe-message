# ============================================================
# @vibe-message/worker-service — BullMQ consumers (push delivery, scheduler,
# HTTP cron, mail). Exposes only GET /health on WORKER_PORT (3201).
#
#   docker build -f apps/worker-service/Dockerfile -t vibe-message-worker .
#
# Build context: the repository root.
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

# bcrypt ships a native binding fetched by its install script
RUN npm ci --ignore-scripts \
  && if [ -d node_modules/bcrypt ]; then npm rebuild bcrypt; fi

# ============================================================
# Stage 2: builder — compile via Nx (libs first through ^build)
# ============================================================
FROM node:24-alpine AS builder
WORKDIR /app
ENV NX_DAEMON=false NX_NO_CLOUD=true

# Root and nested (per-workspace) node_modules
COPY --from=deps /app ./
COPY . .

RUN npx nx build @vibe-message/worker-service --configuration=production --skip-sync \
  && mkdir -p apps/worker-service/node_modules

# ============================================================
# Stage 3: runner — lean production image
# ============================================================
FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
# Workspace libs resolve through node_modules symlinks to libs/*/dist
COPY --from=builder /app/libs ./libs
COPY --from=builder /app/apps/worker-service/package.json ./apps/worker-service/package.json
COPY --from=builder /app/apps/worker-service/node_modules ./apps/worker-service/node_modules
# dist/assets/templates holds the EJS mail templates
COPY --from=builder /app/apps/worker-service/dist ./apps/worker-service/dist

EXPOSE 3201
CMD ["node", "apps/worker-service/dist/main.js"]
