import React from 'react';
import { Callout } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  M,
  OptionTable,
  Prose,
} from '@/features/docs/components/DocBlocks';

/** Marks a key the self-hosted compose file does not pass through as it ships. */
const NotPassed: React.FC = () => (
  <span className="mt-1 block text-xs text-ink-muted">
    Add it to <M>x-backend-env</M> to use it with the compose file.
  </span>
);

const BUILT_IN = 'built-in value';

export const Configuration: React.FC = () => (
  <DocSection id="configuration">
    <Prose>
      <p>
        The gateway and the worker read the same environment variables, and both check them at
        start-up: a missing required key or a value of the wrong type stops the process with a list
        of every problem. Give both containers the same values. Booleans are true only for the
        string <code>true</code>; an empty number falls back to its default.
      </p>
      <p>
        With the self-hosted compose file, only the keys it lists reach the containers. Keys marked
        below need to be added to its <code>x-backend-env</code> block first.
      </p>
    </Prose>

    <DocHeading id="config-app" />
    <OptionTable
      label="Key"
      showDefault
      caption="Runtime keys"
      rows={[
        {
          name: 'NODE_ENV',
          type: 'string',
          def: 'development',
          children: (
            <>
              <M>production</M> in the images. On the hosted service it also removes the <M>/api</M>{' '}
              prefix (the ingress strips it); self-hosted installs keep it.
            </>
          ),
        },
        {
          name: 'PORT',
          type: 'number',
          children: 'Gateway port. Older name, used when GATEWAY_PORT is not set.',
        },
        {
          name: 'GATEWAY_PORT',
          type: 'number',
          def: '3201',
          children: 'Gateway port. Wins over PORT. The compose file sets both from PORT.',
        },
        {
          name: 'WORKER_PORT',
          type: 'number',
          def: '3203',
          children: 'Port of the worker’s health endpoint (containers explicitly set 3201).',
        },
        {
          name: 'LOG_LEVEL',
          type: 'string',
          def: 'info',
          children: (
            <>
              <M>fatal</M>, <M>error</M>, <M>warn</M>, <M>info</M>, <M>debug</M>, <M>trace</M> or{' '}
              <M>silent</M>. Logs go to standard output.
              <NotPassed />
            </>
          ),
        },
      ]}
    />

    <DocHeading id="config-database" />
    <OptionTable
      label="Key"
      showDefault
      caption="Database keys"
      rows={[
        {
          name: 'DATABASE_URL',
          type: 'string',
          required: true,
          children: (
            <>
              PostgreSQL connection string, <M>postgresql://user:password@host:5432/database</M>.
              Migrations run on every start.
            </>
          ),
        },
        {
          name: 'DB_SYNCHRONIZE',
          type: 'boolean',
          def: 'false',
          children:
            'Lets the ORM alter tables to match the code. Only for throwaway databases; keep it off.',
        },
        {
          name: 'DB_LOGGING',
          type: 'boolean',
          def: 'false',
          children: (
            <>
              Logs every SQL query.
              <NotPassed />
            </>
          ),
        },
      ]}
    />

    <DocHeading id="config-auth" />
    <OptionTable
      label="Key"
      showDefault
      caption="Authentication keys"
      rows={[
        {
          name: 'JWT_SECRET',
          type: 'string',
          required: true,
          children:
            'Signs the dashboard access token (vm_at cookie), and by default the refresh token and the cookies. Changing it signs everyone out. Use 32 random bytes or more.',
        },
        {
          name: 'JWT_ACCESS_EXPIRATION',
          type: 'duration',
          def: '15m',
          children:
            'Lifetime of the access token. The console refreshes it silently with POST /api/auth/refresh.',
        },
        {
          name: 'JWT_REFRESH_EXPIRATION',
          type: 'duration',
          def: '7d',
          children:
            'Session length when "Keep me signed in" is ticked; the cookies survive a browser restart.',
        },
        {
          name: 'JWT_REFRESH_EXPIRATION_SHORT_TERM',
          type: 'duration',
          def: '12h',
          children: 'Session length without "Keep me signed in"; the cookies end with the browser.',
        },
        {
          name: 'COOKIE_SECURE',
          type: 'boolean',
          def: 'auto',
          children:
            'Adds the Secure flag to the session cookies. Unset: on in cloud production only. Set true for a self-hosted console served over https.',
        },
        {
          name: 'RSA_PRIVATE_KEY',
          type: 'PEM',
          children:
            'Key pair that protects passwords in transit (RSA-OAEP, at least 2048 bits). Unset: one is generated once and kept in Redis. RSA_PRIVATE_KEY_PATH reads it from a file.',
        },
        {
          name: 'SUPER_ADMIN_EMAIL',
          type: 'string',
          required: true,
          children:
            'Email of the super admin created on start when the installation has none. Ignored afterwards.',
        },
        {
          name: 'SUPER_ADMIN_PASSWORD',
          type: 'string',
          required: true,
          children:
            'Initial password of that account. Change it in the console after first sign-in.',
        },
        {
          name: 'SUPER_ADMIN_NAME',
          type: 'string',
          def: 'Super Admin',
          children: 'Display name of that account.',
        },
        {
          name: 'SWAGGER_USER',
          type: 'string',
          def: BUILT_IN,
          children: (
            <>
              Basic-auth user for <M>/docs</M>. Set it on every public installation.
              <NotPassed />
            </>
          ),
        },
        {
          name: 'SWAGGER_PASS',
          type: 'string',
          def: BUILT_IN,
          children: (
            <>
              Basic-auth password for <M>/docs</M>.
              <NotPassed />
            </>
          ),
        },
      ]}
    />

    <DocHeading id="config-vapid" />
    <OptionTable
      label="Key"
      showDefault
      caption="VAPID keys"
      rows={[
        {
          name: 'VAPID_PUBLIC_KEY',
          type: 'string',
          def: 'empty',
          children: (
            <>
              Base64url public key, from <M>npx web-push generate-vapid-keys</M>. Served to browsers
              by <M>/sdk/vapid-public-key</M>.
            </>
          ),
        },
        {
          name: 'VAPID_PRIVATE_KEY',
          type: 'string',
          def: 'empty',
          children: 'The matching private key. Signs every push. Keep it secret.',
        },
        {
          name: 'VAPID_SUBJECT',
          type: 'string',
          def: 'mailto:admin@example.com',
          children: (
            <>
              Contact for push services, a <M>mailto:</M> or <M>https:</M> URL. Apple rejects some
              placeholder addresses, so use a real one.
            </>
          ),
        },
      ]}
    />
    <Prose>
      <p>
        When the keys are empty, contain <code>...</code>, are shorter than 30 characters or are not
        a valid pair, the first gateway or worker to start generates a pair and stores it in Redis
        under <code>vibe:vapid-keys</code>; every other process reads the same pair. If Redis is
        wiped, a new pair is generated and every existing subscription stops working until each
        browser registers again. Browsers bind a subscription to the public key, so never change a
        configured pair either.
      </p>
    </Prose>

    <DocHeading id="config-http" />
    <OptionTable
      label="Key"
      showDefault
      caption="HTTP keys"
      rows={[
        {
          name: 'ALLOWED_ORIGINS',
          type: 'string',
          def: 'http://localhost:5173',
          children: (
            <>
              Comma-separated origins allowed to call the dashboard routes from a browser. SDK, push
              and health routes accept any origin. Self-hosted mode and development accept any
              origin everywhere; the compose file sets <M>*</M>.
            </>
          ),
        },
        {
          name: 'FRONTEND_URL',
          type: 'string',
          def: 'first ALLOWED_ORIGINS entry',
          children: (
            <>
              Public address of the console, used in email links (verification, password reset).
              With <M>ALLOWED_ORIGINS=*</M> the fallback is <M>*</M>, which breaks those links, so
              set it on self-hosted installs.
              <NotPassed />
            </>
          ),
        },
        {
          name: 'THROTTLE_TTL',
          type: 'number',
          def: '60',
          children: (
            <>
              Rate-limit window in seconds.
              <NotPassed />
            </>
          ),
        },
        {
          name: 'THROTTLE_LIMIT',
          type: 'number',
          def: '100',
          children: (
            <>
              Requests per client address per window, across all gateway instances.
              <NotPassed />
            </>
          ),
        },
      ]}
    />

    <DocHeading id="config-redis" />
    <OptionTable
      label="Key"
      showDefault
      caption="Redis keys"
      rows={[
        {
          name: 'REDIS_URL',
          type: 'string',
          children: (
            <>
              Full connection URL, <M>redis://user:pass@host:6379/0</M> or <M>rediss://</M> for TLS.
              Used instead of the host and port when set.
            </>
          ),
        },
        { name: 'REDIS_HOST', type: 'string', def: 'localhost', children: 'Redis host.' },
        { name: 'REDIS_PORT', type: 'number', def: '6379', children: 'Redis port.' },
        { name: 'REDIS_PASSWORD', type: 'string', children: 'Password, if Redis requires one.' },
        {
          name: 'REDIS_USERNAME',
          type: 'string',
          children: (
            <>
              ACL user name.
              <NotPassed />
            </>
          ),
        },
        {
          name: 'REDIS_DB',
          type: 'number',
          def: '0',
          children: (
            <>
              Database number.
              <NotPassed />
            </>
          ),
        },
        { name: 'REDIS_TLS', type: 'boolean', def: 'false', children: 'Connect over TLS.' },
        {
          name: 'REDIS_KEY_PREFIX',
          type: 'string',
          def: 'empty',
          children: (
            <>
              Prefix for cache, token and rate-limit keys, to share one Redis between installs.
              Queue keys are not prefixed, so two installs still need separate Redis databases.
              <NotPassed />
            </>
          ),
        },
      ]}
    />

    <DocHeading id="config-smtp" />
    <OptionTable
      label="Key"
      showDefault
      caption="SMTP keys"
      rows={[
        {
          name: 'SMTP_HOST',
          type: 'string',
          def: 'empty',
          children:
            'SMTP server. When empty, the SMTP settings saved in the console (System settings) are used; with neither, no email is sent and email features are hidden.',
        },
        { name: 'SMTP_PORT', type: 'number', def: '587', children: 'SMTP port.' },
        {
          name: 'SMTP_SECURE',
          type: 'boolean',
          def: 'false',
          children: (
            <>
              <M>true</M> for implicit TLS (port 465); <M>false</M> uses STARTTLS when offered.
            </>
          ),
        },
        { name: 'SMTP_USER', type: 'string', children: 'SMTP user name.' },
        { name: 'SMTP_PASS', type: 'string', children: 'SMTP password.' },
        {
          name: 'SMTP_FROM',
          type: 'string',
          def: 'SMTP_USER',
          children:
            'Sender address of every email. Falls back to SMTP_USER, then a built-in address.',
        },
        {
          name: 'SMTP_TLS_REJECT_UNAUTHORIZED',
          type: 'boolean',
          def: 'true',
          children: (
            <>
              Set to <M>false</M> to accept a self-signed certificate on the SMTP server.
              <NotPassed />
            </>
          ),
        },
      ]}
    />

    <DocHeading id="config-enterprise" />
    <OptionTable
      label="Key"
      showDefault
      caption="Enterprise keys"
      rows={[
        {
          name: 'IS_SELF_HOSTED',
          type: 'boolean',
          def: 'false',
          children: (
            <>
              Turns on self-hosted mode (see <DocLink to="sh-differences">how it differs</DocLink>).{' '}
              <M>true</M> in the compose file.
            </>
          ),
        },
        {
          name: 'ENTERPRISE_KEY',
          type: 'string',
          children: 'Your licence key. Required in self-hosted mode; the gateway exits without it.',
        },
        {
          name: 'VIBE_MAIN_SERVER_URL',
          type: 'string',
          def: 'http://localhost:3201/api',
          children: (
            <>
              Where the licence is checked. The compose file defaults it to{' '}
              <M>https://vibemessage.sailorlabs.in/api</M>; leave it there.
            </>
          ),
        },
      ]}
    />

    <DocHeading id="config-internal" />
    <OptionTable
      label="Key"
      showDefault
      caption="Internal keys"
      rows={[
        {
          name: 'VIBE_SYSTEM_KEY',
          type: 'string',
          def: BUILT_IN,
          children: (
            <>
              Encrypts stored notifications. Must be the same in gateway and worker. Set it before
              the first start and never change it (see{' '}
              <DocLink to="enc-rest">encryption at rest</DocLink>).
            </>
          ),
        },
        {
          name: 'NOTIFICATION_URL',
          type: 'string',
          def: 'http://localhost:3000',
          children: (
            <>
              API root (with <M>/api</M>) that the gateway and worker call to send dashboard
              notifications through the built-in app. The compose file points it at the gateway
              container. A wrong value only breaks those notifications.
            </>
          ),
        },
        {
          name: 'ADMIN_APP_ID',
          type: 'string',
          def: BUILT_IN,
          children: (
            <>
              App ID of the built-in notifications app. Read only when that app is first created.
              <NotPassed />
            </>
          ),
        },
        {
          name: 'ADMIN_SECRET_KEY',
          type: 'string',
          def: BUILT_IN,
          children: (
            <>
              Its secret key, read at creation too. Set a random value on public installs.
              <NotPassed />
            </>
          ),
        },
        {
          name: 'ADMIN_PUBLIC_KEY',
          type: 'string',
          def: 'VAPID public key',
          children: (
            <>
              Its public key, read at creation.
              <NotPassed />
            </>
          ),
        },
      ]}
    />
    <Callout title="Built-in values">
      Keys marked &ldquo;built-in value&rdquo; have a default in the public source code. Treat it as
      known to everyone and set your own on any installation reachable from the internet.
    </Callout>

    <DocHeading id="config-workers" />
    <OptionTable
      label="Key"
      showDefault
      caption="Worker keys"
      rows={[
        {
          name: 'PUSH_WORKER_CONCURRENCY',
          type: 'number',
          def: '5',
          children: (
            <>
              Notifications each worker delivers at the same time. Every notification already sends
              to all its devices in parallel, so raise this for many small sends, and add workers
              for more.
              <NotPassed />
            </>
          ),
        },
      ]}
    />
    <Prose>
      <p>
        The console reads <code>VITE_API_URL</code>, <code>VITE_ADMIN_APP_ID</code> and{' '}
        <code>VITE_ADMIN_PUBLIC_KEY</code> when it is built, not at run time. Unset,{' '}
        <code>VITE_API_URL</code> means <code>/api</code> on the console&apos;s own address, which
        is what the self-hosted image serves. They only matter when you build the frontend yourself.
      </p>
    </Prose>
  </DocSection>
);
