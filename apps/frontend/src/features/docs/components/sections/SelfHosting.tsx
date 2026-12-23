import React from 'react';
import { Link } from 'react-router-dom';
import { Callout, CodeBlock } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  M,
  OptionTable,
  Prose,
  SimpleTable,
} from '@/features/docs/components/DocBlocks';

const REPO = 'https://github.com/sailorlabs-in/vibe-message';

const ENV_SAMPLE = `# Gateway port inside the container (published on host port 5001)
PORT=5000

# Licence (required)
ENTERPRISE_KEY=vibe_ent_your_licence_key
VIBE_MAIN_SERVER_URL=https://vibemessage.sailorlabs.in/api

# Secrets: the compose file has public defaults, replace them before the first start
JWT_SECRET=a-long-random-string            # openssl rand -hex 32
VIBE_SYSTEM_KEY=another-long-random-string # openssl rand -hex 32, never change it later

# First super admin, created on first start
SUPER_ADMIN_EMAIL=admin@example.com
SUPER_ADMIN_PASSWORD=choose-a-strong-password
SUPER_ADMIN_NAME=Super Admin

# VAPID keys (recommended): npx web-push generate-vapid-keys
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:admin@example.com

# SMTP (optional; can also be set in the console under Profile, System)
# SMTP_HOST=smtp.example.com
# SMTP_PORT=587
# SMTP_SECURE=false
# SMTP_USER=
# SMTP_PASS=
# SMTP_FROM=push@example.com`;

const NGINX = `server {
  listen 443 ssl http2;
  server_name push.example.com;

  ssl_certificate     /etc/letsencrypt/live/push.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/push.example.com/privkey.pem;

  client_max_body_size 1m;

  location / {
    proxy_pass http://127.0.0.1:5001;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}`;

const CADDY = `push.example.com {
  reverse_proxy 127.0.0.1:5001
}`;

const BACKUP = `# Database: a consistent dump while everything keeps running
docker exec vibe-postgres-selfhosted \\
  pg_dump -U postgres -d vibe_message -Fc > vibe-$(date +%F).dump

# Restore into an empty database (stop the gateway and worker first)
docker compose stop vibe-message-selfhosted vibe-message-selfhosted-worker
docker exec -i vibe-postgres-selfhosted \\
  pg_restore -U postgres -d vibe_message --clean --if-exists < vibe-2026-03-01.dump
docker compose start vibe-message-selfhosted vibe-message-selfhosted-worker

# Redis snapshot (queues, delayed scheduled pushes, generated VAPID keys)
docker exec vibe-redis-selfhosted redis-cli SAVE
docker cp vibe-redis-selfhosted:/data/dump.rdb ./redis-$(date +%F).rdb`;

export const SelfHosting: React.FC = () => (
  <DocSection id="self-hosting">
    <Prose>
      <p>
        Run the whole platform on your own servers with Docker Compose: no shared limits, and your
        devices and notifications never leave your infrastructure. You need Docker with the Compose
        plugin, a host that can reach the hosted service once at start-up, and an enterprise licence
        key, which you request from the Enterprise tab of your <Link to="/profile">profile</Link> on
        the hosted service.
      </p>
    </Prose>

    <DocHeading id="sh-what-runs" />
    <OptionTable
      label="Service"
      hideType
      caption="Self-hosted services"
      rows={[
        {
          name: 'vibe-message-selfhosted',
          children:
            'The gateway: the API under /api, Swagger at /docs and the web console at /. Runs database migrations and creates the super admin on start. Host port 5001.',
        },
        {
          name: 'vibe-message-selfhosted-worker',
          children:
            'Delivers notifications, runs scheduled pushes, drip campaigns, cron jobs and the nightly clean-up, and sends email. Without it nothing is delivered. Health check on its port 3201.',
        },
        {
          name: 'postgres-selfhosted',
          children: 'PostgreSQL 16, database vibe_message, data in a named volume. Host port 5433.',
        },
        {
          name: 'redis-selfhosted',
          children: 'Redis 7 for queues, cache, rate limits and tokens. Host port 6380.',
        },
      ]}
    />
    <Prose>
      <p>
        Gateway and worker scale independently: run more worker containers for more delivery
        throughput, all pointing at the same database and Redis.
      </p>
    </Prose>

    <DocHeading id="sh-differences" />
    <SimpleTable
      caption="Self-hosted compared with the hosted service"
      headers={['Area', 'Self-hosted behaviour']}
      rows={[
        [
          'Sign-ups',
          'Approved at once, without email verification, with no app or cron-job limits.',
        ],
        ['CORS', 'Every route accepts any origin.'],
        [
          'API prefix',
          <>
            Always <M>/api</M>, so the SDK <M>baseUrl</M> is <M>https://your-host/api</M>.
          </>,
        ],
        ['Web console', 'Served by the gateway from the same address.'],
        ['Licensing', 'The licence routes answer 403 and are hidden from Swagger.'],
        ['Docs page', 'The console links to the hosted documentation.'],
      ]}
    />

    <DocHeading id="sh-env" />
    <Prose>
      <p>
        Everything lives in the <code>selfhosted/</code> folder of the{' '}
        <a href={REPO} target="_blank" rel="noreferrer">
          repository
        </a>
        . Copy the sample environment file and edit it:
      </p>
    </Prose>
    <CodeBlock
      samples={{
        label: 'Terminal',
        language: 'bash',
        code: `git clone ${REPO}.git
cd vibe-message/selfhosted
cp .env.sample .env`,
      }}
    />
    <CodeBlock samples={{ label: '.env', language: 'bash', code: ENV_SAMPLE }} />
    <Callout tone="bad" title="Replace the default secrets">
      The compose file falls back to public example values for <M>JWT_SECRET</M>,{' '}
      <M>VIBE_SYSTEM_KEY</M>, the database password and the super admin password. Set your own
      before the first start. <M>VIBE_SYSTEM_KEY</M> cannot be changed later without losing stored
      notifications.
    </Callout>
    <Callout title="Only listed keys reach the containers">
      The compose file passes an explicit list of variables to both containers. Keys such as{' '}
      <M>FRONTEND_URL</M>, <M>LOG_LEVEL</M>, <M>THROTTLE_LIMIT</M> or <M>PUSH_WORKER_CONCURRENCY</M>{' '}
      do nothing in <M>.env</M> until you add them to the <M>x-backend-env</M> block. Add{' '}
      <M>FRONTEND_URL</M> (your public console address) at least: without it, password reset emails
      contain a broken link. See the <DocLink to="configuration">configuration reference</DocLink>.
    </Callout>

    <DocHeading id="sh-start" />
    <CodeBlock
      samples={{
        label: 'Terminal',
        language: 'bash',
        code: `docker compose up -d
docker compose logs -f vibe-message-selfhosted   # watch the licence check and migrations`,
      }}
    />
    <OptionTable
      label="Address"
      hideType
      caption="Self-hosted addresses"
      rows={[
        { name: 'http://localhost:5001', children: 'Web console. Sign in as the super admin.' },
        { name: 'http://localhost:5001/api', children: 'API. Use it as the SDK baseUrl.' },
        {
          name: 'http://localhost:5001/api/health',
          children: 'Health of the database, Redis and queues.',
        },
        { name: 'http://localhost:5001/docs', children: 'Swagger, behind basic auth.' },
      ]}
    />
    <Prose>
      <p>
        On first start the gateway creates the schema, the super admin and the built-in
        notifications app; the worker starts once the gateway is up. A healthy gateway logs{' '}
        <code>Enterprise License verified successfully</code> followed by the address it listens on.
      </p>
    </Prose>

    <DocHeading id="sh-proxy" />
    <Prose>
      <p>
        Browsers only allow service workers and push on HTTPS pages (and on <code>localhost</code>),
        and your sites will call the API from HTTPS pages, so put a reverse proxy with a certificate
        in front of port 5001. Forward the whole host, keep the path as it is, and pass{' '}
        <code>X-Forwarded-For</code>: the gateway trusts exactly one proxy hop when it reads the
        client address for rate limiting.
      </p>
    </Prose>
    <CodeBlock
      samples={[
        { label: 'nginx', language: 'nginx', code: NGINX },
        { label: 'Caddy', language: 'text', code: CADDY },
      ]}
    />
    <Prose>
      <p>
        With more than one proxy in front (for example a CDN and nginx), the address the gateway
        sees is the inner proxy&apos;s, and all clients share one rate limit. Raise{' '}
        <code>THROTTLE_LIMIT</code> or make the outer proxy pass the real address.
      </p>
    </Prose>

    <DocHeading id="sh-external" />
    <Prose>
      <p>
        To use a managed database and Redis, set their connection details in <code>.env</code> and
        start only the two backend containers:
      </p>
    </Prose>
    <CodeBlock
      samples={[
        {
          label: '.env',
          language: 'bash',
          code: `DATABASE_URL=postgresql://user:password@db.example.com:5432/vibe_message
REDIS_HOST=redis.example.com
REDIS_PORT=6379
# or REDIS_URL=redis://user:password@redis.example.com:6379/0 (rediss:// for TLS)
# REDIS_PASSWORD=
# REDIS_TLS=true`,
        },
        {
          label: 'Terminal',
          language: 'bash',
          code: 'docker compose up -d vibe-message-selfhosted vibe-message-selfhosted-worker',
        },
      ]}
    />
    <Prose>
      <ul>
        <li>
          The schema is created by migrations on the first start. A database created by a version
          from before migrations is detected and left as it is.
        </li>
        <li>
          Redis must keep keys without an expiry (<code>maxmemory-policy noeviction</code>); BullMQ
          loses jobs on an evicting Redis.
        </li>
      </ul>
    </Prose>

    <DocHeading id="sh-connect" />
    <Prose>
      <p>
        Create an app in your console, then give both SDK clients your API root as{' '}
        <code>baseUrl</code>, including <code>/api</code>:
      </p>
    </Prose>
    <CodeBlock
      samples={[
        {
          label: 'Browser',
          language: 'ts',
          code: `const client = initNotificationClient({
  appId: 'app_your_app_id',
  publicKey: 'sk_your_public_key',
  baseUrl: 'https://push.example.com/api',
});`,
        },
        {
          label: 'Node.js',
          language: 'ts',
          code: `const vibe = initServerClient({
  appId: 'app_your_app_id',
  secretKey: process.env.VIBE_SECRET_KEY!,
  baseUrl: 'https://push.example.com/api',
});`,
        },
      ]}
    />
    <Prose>
      <p>
        <code>registerDevice</code> passes the same <code>baseUrl</code> to the service worker in
        its script URL, so delivery receipts go to your server too. A service worker registered
        without it (for example by your own code) reports to <code>http://localhost:3000/api</code>;
        see <DocLink to="faq-self-hosted-url">receipts go to the wrong server</DocLink>.
      </p>
    </Prose>

    <DocHeading id="sh-license" />
    <Prose>
      <p>Each time the gateway starts it checks the licence:</p>
      <ol>
        <li>
          It reads <code>ENTERPRISE_KEY</code>. If it is missing, the container exits.
        </li>
        <li>
          It calls <code>GET {'{VIBE_MAIN_SERVER_URL}'}/user/verify-license?licenseKey=…</code> on
          the hosted service.
        </li>
        <li>
          If the key is valid and its owner&apos;s account is approved, it logs the owner&apos;s
          name and starts. If the key is unknown, revoked or replaced, the owner is not approved, or
          the hosted service cannot be reached, it exits with code 1 and Docker restarts it.
        </li>
      </ol>
      <p>
        The check only runs at start-up, and only in the gateway: a running install keeps working if
        the hosted service is down, and a revoked key takes effect at the next restart. Replacing
        your key on the hosted service (Profile, Enterprise) stops the old one at the next restart,
        so update <code>ENTERPRISE_KEY</code> and run <code>docker compose up -d</code> again.
      </p>
    </Prose>

    <DocHeading id="sh-upgrade" />
    <CodeBlock
      samples={{
        label: 'Terminal',
        language: 'bash',
        code: `cd vibe-message/selfhosted
git pull                    # newer compose file, if any
docker compose pull         # newest images
docker compose up -d        # recreates changed containers`,
      }}
    />
    <Prose>
      <ul>
        <li>Back up the database first (below).</li>
        <li>
          Migrations run automatically when the new gateway starts; the worker waits for it.
          Downgrading is not supported once a newer migration has run.
        </li>
        <li>
          Jobs waiting in Redis survive the restart, so queued and scheduled notifications are not
          lost.
        </li>
        <li>
          Registered devices keep working as long as the VAPID keys stay the same. Set them
          explicitly instead of relying on the generated pair in Redis.
        </li>
      </ul>
    </Prose>

    <DocHeading id="sh-backup" />
    <CodeBlock maxHeight={480} samples={{ label: 'Terminal', language: 'bash', code: BACKUP }} />
    <SimpleTable
      caption="What to back up"
      headers={['What', 'Why']}
      rows={[
        [
          'PostgreSQL',
          'Users, apps, keys, devices, history, drip campaigns, cron jobs. Essential.',
        ],
        [
          <>
            <M>.env</M>
          </>,
          <>
            <M>VIBE_SYSTEM_KEY</M> decrypts stored notifications, <M>JWT_SECRET</M> keeps sessions
            valid, the VAPID keys keep devices subscribed. Store it with the dump, securely.
          </>,
        ],
        [
          'Redis',
          'Pending and delayed jobs, and the VAPID pair if you let the server generate one. Everything else in it is a cache or expires.',
        ],
      ]}
    />
  </DocSection>
);
