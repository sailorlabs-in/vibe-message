import React from 'react';
import { ERROR_DEFINITIONS, type ErrorCode } from '@vibe-message/shared-constants';
import { Callout, CodeBlock } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  Endpoint,
  M,
  OptionTable,
  Prose,
  SimpleTable,
} from '@/features/docs/components/DocBlocks';
import { CLOUD_API } from '@/features/docs/docsNav';

/** Error table for one route; the status comes from the shared error catalogue. */
const RouteErrors: React.FC<{ caption: string; rows: [ErrorCode, React.ReactNode][] }> = ({
  caption,
  rows,
}) => (
  <SimpleTable
    caption={caption}
    headers={['Status', 'Error code', 'When']}
    rows={rows.map(([code, when]) => [
      String(ERROR_DEFINITIONS[code].status),
      <M key="c">{code}</M>,
      when,
    ])}
  />
);

const COMMON_SDK_ERRORS: [ErrorCode, React.ReactNode][] = [
  [
    'payload.required',
    <>
      <M>appId</M> or <M>payload</M> is missing, or the body was not sent as <M>application/json</M>
      .
    </>,
  ],
  ['app.not-found', 'No app has this App ID, or the app is switched off.'],
  [
    'payload.invalid-encryption',
    'The payload does not decrypt to JSON with the expected key (wrong key, rotated key, or broken ciphertext).',
  ],
];

const CURL_SEND = `APP_ID=app_your_app_id
BODY='{"notification":{"title":"Deploy finished","body":"v2.4.0 is live."},"targets":{"externalUserIds":["user_123"]}}'
PAYLOAD=$(printf '%s' "$BODY" | openssl enc -aes-256-cbc -salt -md md5 -base64 -A -pass "pass:$VIBE_SECRET_KEY" 2>/dev/null)

curl -sS -X POST ${CLOUD_API}/push/send \\
  -H 'Content-Type: application/json' \\
  -d "{\\"appId\\":\\"$APP_ID\\",\\"payload\\":\\"$PAYLOAD\\"}"`;

const HEALTH = `{
  "success": true,
  "data": {
    "status": "ok",
    "checks": {
      "database": { "status": "ok" },
      "redis": { "status": "ok", "latencyMs": 1 },
      "queues": {
        "status": "ok",
        "pushNotification": { "waiting": 0, "active": 0, "completed": 412, "failed": 0, "delayed": 3 },
        "activeCronSchedules": [
          { "name": "midnight-cleanup", "pattern": "0 0 * * *", "next": "2026-03-02T00:00:00.000Z" },
          { "name": "timezone-drip-scheduler", "pattern": "* * * * *", "next": "2026-03-01T14:31:00.000Z" }
        ]
      },
      "server": { "status": "ok", "uptime": 86400, "uptimeHuman": "1d 0h 0m 0s", "...": "..." },
      "scheduler": { "status": "ok", "engine": "BullMQ", "repeatableCount": 2 }
    },
    "timestamp": "2026-03-01T14:30:12.000Z"
  }
}`;

export const RestApi: React.FC = () => (
  <DocSection id="rest-api">
    <Prose>
      <p>
        The SDK is a thin layer over these routes. Call them directly from a backend that is not
        Node.js, or from a service worker you wrote yourself. They are a stable contract: their
        paths, request shapes and success bodies do not change, so older SDK versions keep working
        against newer servers.
      </p>
    </Prose>

    <DocHeading id="api-base-url" />
    <Prose>
      <ul>
        <li>
          Hosted: <code>{CLOUD_API}</code>
        </li>
        <li>
          Self-hosted: your server&apos;s address followed by <code>/api</code>, for example{' '}
          <code>https://push.example.com/api</code>.
        </li>
        <li>
          Send JSON with <code>Content-Type: application/json</code>. Bodies over 100 KB are refused
          with <code>413</code>.
        </li>
        <li>
          Successful responses have <code>{'"success": true'}</code>. Errors have{' '}
          <code>{'"success": false'}</code>, a <code>message</code> and an <code>errorCode</code>{' '}
          (see the <DocLink to="errors-format">error format</DocLink>). Every response carries an{' '}
          <code>x-request-id</code> header; quote it when you report a problem.
        </li>
        <li>
          All routes share the <DocLink to="limits-rate">rate limit</DocLink> except{' '}
          <code>/health</code>.
        </li>
      </ul>
    </Prose>

    <DocHeading id="api-auth" />
    <SimpleTable
      caption="Authentication by route"
      headers={['Route', 'Authentication']}
      rows={[
        [<M key="r">GET /sdk/vapid-public-key</M>, 'None.'],
        [
          <M key="r">POST /sdk/register-device</M>,
          'Payload encrypted with the public key, and the public key repeated inside it.',
        ],
        [<M key="r">POST /sdk/unregister-device</M>, 'Payload encrypted with the public key.'],
        [<M key="r">POST /push/send</M>, 'Payload encrypted with the secret key.'],
        [<M key="r">POST /sdk/track</M>, 'None; anyone who knows a log id can report on it.'],
        [<M key="r">GET /health</M>, 'None.'],
        [<M key="r">GET /user/verify-license</M>, 'None; the key itself is the secret.'],
      ]}
    />
    <Prose>
      <p>
        No route takes an API key header. How to build the encrypted payload is described in{' '}
        <DocLink to="enc-transit">request encryption</DocLink>. Dashboard routes use a signed-in
        session instead and are not part of this contract.
      </p>
    </Prose>

    <DocHeading id="api-vapid" />
    <Endpoint method="GET" path="/sdk/vapid-public-key" />
    <Prose>
      <p>
        The installation&apos;s VAPID public key, used as <code>applicationServerKey</code> in{' '}
        <code>pushManager.subscribe</code>. It is the same for every app on the installation.
      </p>
    </Prose>
    <CodeBlock
      samples={[
        {
          label: 'curl',
          language: 'bash',
          code: `curl -sS ${CLOUD_API}/sdk/vapid-public-key`,
        },
        {
          label: '200',
          language: 'json',
          code: `{ "success": true, "data": { "publicKey": "BOrBn7_jKh4Q..." } }`,
        },
      ]}
    />

    <DocHeading id="api-register" />
    <Endpoint method="POST" path="/sdk/register-device" />
    <CodeBlock
      samples={[
        {
          label: 'Body',
          language: 'json',
          code: `{ "appId": "app_your_app_id", "payload": "U2FsdGVkX1..." }`,
        },
        {
          label: 'Payload before encryption',
          language: 'json',
          code: `{
  "publicKey": "sk_your_public_key",
  "externalUserId": "user_123",
  "subscription": {
    "endpoint": "https://fcm.googleapis.com/fcm/send/...",
    "keys": { "p256dh": "BNc...", "auth": "tBH..." }
  },
  "timezone": "Europe/Berlin"
}`,
        },
        {
          label: '201',
          language: 'json',
          code: `{
  "success": true,
  "data": { "deviceId": 1532, "message": "Device registered successfully" }
}`,
        },
      ]}
    />
    <OptionTable
      label="Field"
      caption="Register fields"
      rows={[
        {
          name: 'publicKey',
          type: 'string',
          required: true,
          children: 'The app\u2019s public key, the same string used to encrypt.',
        },
        {
          name: 'externalUserId',
          type: 'string',
          required: true,
          children: 'Your id for the user. Any non-empty string.',
        },
        {
          name: 'subscription',
          type: 'object',
          required: true,
          children: (
            <>
              <M>PushSubscription.toJSON()</M>: <M>endpoint</M> and <M>keys.p256dh</M>,{' '}
              <M>keys.auth</M>.
            </>
          ),
        },
        {
          name: 'timezone',
          type: 'string',
          children: (
            <>
              IANA name for drip timing, default <M>UTC</M>. It is not validated; an unknown name
              breaks drip campaigns for the app.
            </>
          ),
        },
      ]}
    />
    <Prose>
      <p>
        The same app, user and endpoint update the existing device (new keys and time zone, active
        again) and return its id; anything else creates a device. The drip start date is only set
        for new devices.
      </p>
    </Prose>
    <RouteErrors
      caption="Register errors"
      rows={[
        ...COMMON_SDK_ERRORS,
        [
          'common.validation-error',
          <>
            A field is missing, for example <M>externalUserId is required</M> or{' '}
            <M>subscription.keys.p256dh and auth are required</M>.
          </>,
        ],
        [
          'app.invalid-sdk-credentials',
          <>
            <M>publicKey</M> inside the payload does not match the app.
          </>,
        ],
      ]}
    />

    <DocHeading id="api-unregister" />
    <Endpoint method="POST" path="/sdk/unregister-device" />
    <CodeBlock
      samples={[
        {
          label: 'Payload before encryption',
          language: 'json',
          code: `{
  "externalUserId": "user_123",
  "endpoint": "https://fcm.googleapis.com/fcm/send/..."
}`,
        },
        {
          label: '200',
          language: 'json',
          code: `{ "success": true, "message": "Device unregistered successfully" }`,
        },
      ]}
    />
    <Prose>
      <p>
        Encrypt with the public key. With <code>endpoint</code>, only that browser is deactivated;
        without it, every device of the user in this app is. Unknown users and endpoints still
        return success. Devices are deactivated, not deleted, and come back when they register
        again.
      </p>
    </Prose>
    <RouteErrors
      caption="Unregister errors"
      rows={[
        ...COMMON_SDK_ERRORS,
        ['common.validation-error', <M key="m">externalUserId is required</M>],
      ]}
    />

    <DocHeading id="api-send" />
    <Endpoint method="POST" path="/push/send" />
    <CodeBlock
      maxHeight={520}
      samples={[
        {
          label: 'Payload before encryption',
          language: 'json',
          code: `{
  "notification": {
    "title": "Build #512 passed",
    "body": "main is green again.",
    "icon": "https://example.com/icon-192.png",
    "click_action": "https://ci.example.com/builds/512",
    "data": { "buildId": 512 }
  },
  "targets": { "externalUserIds": ["user_123", "user_456"] },
  "scheduledAt": "2026-05-25T14:30:00Z"
}`,
        },
        { label: 'curl', language: 'bash', code: CURL_SEND },
        {
          label: '200',
          language: 'json',
          code: `{
  "success": true,
  "data": {
    "notificationId": 4821,
    "sent": 0,
    "failed": 0,
    "message": "Notification queued for delivery in background"
  }
}`,
        },
      ]}
    />
    <OptionTable
      label="Field"
      caption="Send fields"
      rows={[
        {
          name: 'notification',
          type: 'object',
          required: true,
          children: (
            <>
              The <DocLink to="payload-fields">notification fields</DocLink>. <M>title</M> is
              required unless <M>silent</M> is <M>true</M>.
            </>
          ),
        },
        {
          name: 'targets.externalUserIds',
          type: 'string[]',
          children: 'User ids to send to. Omit or leave empty for every active device of the app.',
        },
        {
          name: 'scheduledAt',
          type: 'string',
          children: (
            <>
              ISO 8601 time with an offset. See <DocLink to="scheduling">scheduling</DocLink>, and
              its known issue beyond 24 hours.
            </>
          ),
        },
      ]}
    />
    <Prose>
      <p>
        <code>sent</code> and <code>failed</code> are always <code>0</code>: delivery happens later
        in the worker. Use <code>notificationId</code> to find the notification in History.
      </p>
    </Prose>
    <RouteErrors
      caption="Send errors"
      rows={[
        ...COMMON_SDK_ERRORS,
        [
          'common.validation-error',
          <>
            <M>notification is required</M> or <M>notification.title is required</M>.
          </>,
        ],
        [
          'common.internal-error',
          <>
            For example a <M>scheduledAt</M> that is not a date.
          </>,
        ],
      ]}
    />

    <DocHeading id="api-track" />
    <Endpoint method="POST" path="/sdk/track" />
    <CodeBlock
      samples={[
        {
          label: 'Body',
          language: 'json',
          code: `{ "logId": 99231, "status": "DELIVERED" }

{ "logId": 99231, "status": "FAILED", "errorMessage": "SW_PROCESS_ERROR: ..." }`,
        },
        {
          label: '200',
          language: 'json',
          code: `{ "success": true, "message": "Notification delivery tracked successfully" }`,
        },
      ]}
    />
    <Prose>
      <p>
        Plain JSON, not encrypted. <code>logId</code> is the <code>notificationLogId</code> from the
        push payload (a positive whole number); <code>status</code> is <code>DELIVERED</code> or{' '}
        <code>FAILED</code>. <code>DELIVERED</code> also records the delivery time. An unknown{' '}
        <code>logId</code> still returns success.
      </p>
    </Prose>
    <RouteErrors
      caption="Track errors"
      rows={[
        [
          'common.validation-error',
          <>
            <M>logId and status are required</M>, <M>Invalid logId</M> or{' '}
            <M>status must be DELIVERED or FAILED</M>.
          </>,
        ],
      ]}
    />

    <DocHeading id="api-health" />
    <Endpoint method="GET" path="/health" />
    <Prose>
      <p>
        The gateway&apos;s view of the database, Redis, the push queue and the system schedules. It
        always answers <code>200</code>; read <code>data.status</code>, which is <code>ok</code> or{' '}
        <code>degraded</code>. It is not rate limited, so point your uptime monitor at it.{' '}
        <code>repeatableCount</code> of <code>0</code> means no worker has started against this
        Redis.
      </p>
    </Prose>
    <CodeBlock maxHeight={460} samples={{ label: '200', language: 'json', code: HEALTH }} />

    <DocHeading id="api-license" />
    <Endpoint method="GET" path="/user/verify-license?licenseKey=vibe_ent_..." />
    <Prose>
      <p>
        Called by every self-hosted gateway when it starts. Only the hosted service answers it;
        self-hosted installs return <code>403</code> with <code>license.self-hosted-disabled</code>.
      </p>
    </Prose>
    <CodeBlock
      samples={[
        {
          label: 'Valid key',
          language: 'json',
          code: `{
  "success": true,
  "data": { "valid": true, "ownerName": "Ada Lovelace", "ownerEmail": "ada@example.com" }
}`,
        },
        {
          label: 'Invalid key',
          language: 'json',
          code: `{ "success": true, "data": { "valid": false } }`,
        },
      ]}
    />
    <Callout title="Dashboard routes are not part of the public API">
      The routes the dashboard uses (apps, members, history, cron jobs, admin) need a signed-in
      session and can change between releases. Swagger at <M>/docs</M> lists them for reference.
      Build integrations on the routes above.
    </Callout>
  </DocSection>
);
