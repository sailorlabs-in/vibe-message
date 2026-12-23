import React from 'react';
import { Link } from 'react-router-dom';
import { Callout, CodeBlock } from '@/components/ui';
import { DocHeading, DocSection, OptionTable, Prose } from '@/features/docs/components/DocBlocks';

const mono = 'font-mono text-xs';
const REPO = 'https://github.com/sailorlabs-in/vibe-message';

const ENV_SAMPLE = `# Gateway port inside the container (published on host port 5001)
PORT=5000

# Licence (required)
ENTERPRISE_KEY=vibe_ent_your_licence_key
VIBE_MAIN_SERVER_URL=https://vibemessage.sailorlabs.in/api

# Secrets: replace both defaults before the first boot
JWT_SECRET=a-long-random-string
VIBE_SYSTEM_KEY=another-long-random-string

# First super admin, created on first boot
SUPER_ADMIN_EMAIL=admin@example.com
SUPER_ADMIN_PASSWORD=choose-a-strong-password
SUPER_ADMIN_NAME=Super Admin

# VAPID keys (optional, recommended): npx web-push generate-vapid-keys
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:admin@example.com

# SMTP (optional; can also be set in the console under Profile > System)
# SMTP_HOST=smtp.example.com
# SMTP_PORT=587
# SMTP_SECURE=false
# SMTP_USER=
# SMTP_PASS=
# SMTP_FROM=push@example.com`;

export const SelfHosting: React.FC = () => (
  <DocSection id="self-hosting">
    <Prose>
      <p>
        Run the whole platform on your own servers with Docker Compose: no shared limits, and your
        devices and notifications never leave your infrastructure. You need Docker with the Compose
        plugin and an enterprise licence key, which you request from the Enterprise tab of your{' '}
        <Link to="/profile">profile</Link> on the hosted service.
      </p>
    </Prose>

    <DocHeading id="sh-what-runs" />
    <OptionTable
      label="Container"
      hideType
      caption="Self-hosted containers"
      rows={[
        {
          name: 'vibe-message-selfhosted',
          children:
            'The gateway: the API under /api, Swagger at /docs, and the web console. Runs database migrations on boot.',
        },
        {
          name: 'vibe-message-selfhosted-worker',
          children:
            'Delivers notifications, runs scheduled pushes, drip campaigns, cron jobs and the nightly cleanup, and sends email. Without it nothing is delivered.',
        },
        { name: 'postgres-selfhosted', children: 'PostgreSQL 16 (host port 5433).' },
        { name: 'redis-selfhosted', children: 'Redis 7 for queues and cache (host port 6380).' },
      ]}
    />
    <Prose>
      <p>A self-hosted install differs from the hosted service in a few ways:</p>
      <ul>
        <li>sign-ups are approved at once, with no app or cron job limits;</li>
        <li>
          email verification and password reset stay hidden until SMTP is configured, in{' '}
          <code>.env</code> or in the console;
        </li>
        <li>the API accepts requests from any origin (CORS);</li>
        <li>the licensing endpoints are switched off.</li>
      </ul>
    </Prose>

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
    <Callout tone="bad" title="Set VIBE_SYSTEM_KEY once">
      Stored notifications are encrypted with <code className={mono}>VIBE_SYSTEM_KEY</code>, and the
      gateway and worker must share it. Changing it later makes existing history unreadable.
    </Callout>
    <Prose>
      <p>
        Without VAPID keys, the first container to start generates a pair and keeps it in Redis.
        That works, but if Redis is ever wiped every browser has to register again. Set them
        explicitly for production.
      </p>
    </Prose>

    <DocHeading id="sh-start" />
    <CodeBlock samples={{ label: 'Terminal', language: 'bash', code: 'docker compose up -d' }} />
    <OptionTable
      label="Address"
      hideType
      caption="Self-hosted addresses"
      rows={[
        { name: 'http://localhost:5001', children: 'Web console. Sign in as the super admin.' },
        {
          name: 'http://localhost:5001/api',
          children: 'API. Use it as the SDK baseUrl.',
        },
        { name: 'http://localhost:5001/docs', children: 'Swagger (basic auth).' },
      ]}
    />
    <Prose>
      <p>
        Put a reverse proxy with HTTPS in front of port 5001 for anything beyond local testing.
        Browsers only allow service workers and push on HTTPS pages (and on <code>localhost</code>).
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
# or REDIS_URL=redis://user:password@redis.example.com:6379/0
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
      <p>The schema is created by migrations on the first boot; no manual setup is needed.</p>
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
  publicKey: 'your-public-key',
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
        The service worker picks up the same <code>baseUrl</code> automatically when{' '}
        <code>registerDevice</code> registers it.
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
          It calls <code>GET {'{VIBE_MAIN_SERVER_URL}'}/user/verify-license</code> on the hosted
          service.
        </li>
        <li>
          If the key is valid and its owner’s account is approved, it starts. If the key is invalid,
          revoked or rotated, the owner is banned, or the hosted service can’t be reached, it exits
          with code 1.
        </li>
      </ol>
      <p>
        Rotating your licence key on the hosted service stops the old one at the next restart.
        Update <code>ENTERPRISE_KEY</code> and run <code>docker compose up -d</code> again.
      </p>
    </Prose>
  </DocSection>
);
