# ============================================================
# @vibe-message/frontend — admin console (Vite + React), served by nginx.
#
#   docker build -f apps/frontend/Dockerfile -t vibe-message-frontend .
#
# Build context: the repository root. VITE_* values come from
# apps/frontend/.env at build time.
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
# Stage 2: builder — compile via Nx (the SDK lib first through ^build)
# ============================================================
FROM node:24-alpine AS builder
WORKDIR /app
ENV NX_DAEMON=false NX_NO_CLOUD=true

COPY --from=deps /app ./
COPY . .
# Also expose the frontend .env at the root, for loadEnv(mode, process.cwd())
RUN (cp apps/frontend/.env* ./ 2>/dev/null || true) \
  && npx nx build @vibe-message/frontend --skip-sync

# ============================================================
# Stage 3: runner — static files behind nginx
# ============================================================
FROM nginx:alpine AS runner

COPY --from=builder /app/apps/frontend/dist /usr/share/nginx/html

# Service worker at the site root
COPY --from=builder /app/apps/frontend/public/push-sw.js /usr/share/nginx/html/

RUN echo 'server { \
    listen 80; \
    server_name localhost; \
    include /etc/nginx/mime.types; \
    root /usr/share/nginx/html; \
    index index.html; \
    location / { \
        try_files $uri $uri/ /index.html; \
    } \
    location /push-sw.js { \
        default_type application/javascript; \
        add_header Service-Worker-Allowed /; \
        add_header Cache-Control "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0"; \
    } \
}' > /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
