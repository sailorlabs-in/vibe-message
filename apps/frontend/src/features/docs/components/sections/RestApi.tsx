import React from 'react';
import { Callout, CodeBlock } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  Endpoint,
  OptionTable,
  Prose,
} from '@/features/docs/components/DocBlocks';
import { CLOUD_API } from '@/features/docs/docsNav';

const mono = 'font-mono text-xs';

const NODE_ENCRYPT = `import CryptoJS from 'crypto-js'; // npm install crypto-js

const encrypt = (body: unknown, key: string) =>
  CryptoJS.AES.encrypt(JSON.stringify(body), key).toString();

const res = await fetch('${CLOUD_API}/push/send', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    appId: 'app_your_app_id',
    payload: encrypt(
      {
        notification: { title: 'Build #512 passed', body: 'main is green again.' },
        targets: { externalUserIds: ['user_123'] },
      },
      process.env.VIBE_SECRET_KEY!
    ),
  }),
});`;

const PYTHON_ENCRYPT = `import base64, hashlib, json, os
import requests
from cryptography.hazmat.primitives import padding
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

def encrypt(body: dict, key: str) -> str:
    """Same output format as CryptoJS.AES.encrypt(text, passphrase)."""
    salt = os.urandom(8)
    derived, block = b"", b""
    while len(derived) < 48:  # EVP_BytesToKey with MD5: 32-byte key + 16-byte IV
        block = hashlib.md5(block + key.encode() + salt).digest()
        derived += block
    padder = padding.PKCS7(128).padder()
    data = padder.update(json.dumps(body).encode()) + padder.finalize()
    enc = Cipher(algorithms.AES(derived[:32]), modes.CBC(derived[32:48])).encryptor()
    return base64.b64encode(b"Salted__" + salt + enc.update(data) + enc.finalize()).decode()

requests.post("${CLOUD_API}/push/send", json={
    "appId": "app_your_app_id",
    "payload": encrypt({
        "notification": {"title": "Build #512 passed", "body": "main is green again."},
        "targets": {"externalUserIds": ["user_123"]},
    }, os.environ["VIBE_SECRET_KEY"]),
})`;

export const RestApi: React.FC = () => (
  <DocSection id="rest-api">
    <Prose>
      <p>
        The SDK is a thin layer over these routes. Call them directly from a backend that isn’t
        Node.js, or from a service worker you wrote yourself. They are a stable contract: older SDK
        versions keep working against newer servers.
      </p>
    </Prose>

    <DocHeading id="api-base-url" />
    <Prose>
      <p>
        Hosted: <code>{CLOUD_API}</code>. Self-hosted: your server’s address followed by{' '}
        <code>/api</code>. Requests and responses are JSON. Successful responses have{' '}
        <code>{'"success": true'}</code>; errors follow the{' '}
        <DocLink to="errors-format">error format</DocLink>.
      </p>
    </Prose>

    <DocHeading id="api-encryption" />
    <Prose>
      <p>
        Register, unregister and send take a body of the form{' '}
        <code>{'{ "appId": "app_…", "payload": "<ciphertext>" }'}</code>. The payload is the JSON
        request encrypted with AES in the CryptoJS passphrase format (Base64 of{' '}
        <code>Salted__</code>, an 8-byte salt and AES-256-CBC ciphertext, key and IV derived with
        OpenSSL’s <code>EVP_BytesToKey</code> using MD5).
      </p>
      <ul>
        <li>
          Device calls are encrypted with the app’s <strong>public key</strong>.
        </li>
        <li>
          <code>/push/send</code> is encrypted with the <strong>secret key</strong>. Being able to
          decrypt it is what proves the request is yours, so there is no separate auth header.
        </li>
      </ul>
    </Prose>
    <CodeBlock
      maxHeight={520}
      samples={[
        { label: 'Node.js', language: 'ts', code: NODE_ENCRYPT },
        { label: 'Python', language: 'py', code: PYTHON_ENCRYPT },
      ]}
    />

    <DocHeading id="api-vapid" />
    <Endpoint method="GET" path="/sdk/vapid-public-key" />
    <Prose>
      <p>
        The server’s VAPID public key, used as <code>applicationServerKey</code> when subscribing.
        No authentication.
      </p>
    </Prose>
    <CodeBlock
      samples={{
        label: '200',
        language: 'json',
        code: `{ "success": true, "data": { "publicKey": "BOrBn7_jKh4Q..." } }`,
      }}
    />

    <DocHeading id="api-register" />
    <Endpoint method="POST" path="/sdk/register-device" />
    <CodeBlock
      samples={[
        {
          label: 'Payload before encryption',
          language: 'json',
          code: `{
  "publicKey": "your-public-key",
  "externalUserId": "user_123",
  "subscription": {
    "endpoint": "https://fcm.googleapis.com/fcm/send/…",
    "keys": { "p256dh": "BNc…", "auth": "tBH…" }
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
    <Prose>
      <p>
        Encrypt with the public key. <code>timezone</code> is an IANA name and defaults to{' '}
        <code>UTC</code>. The same user and endpoint update the existing device.
      </p>
    </Prose>

    <DocHeading id="api-unregister" />
    <Endpoint method="POST" path="/sdk/unregister-device" />
    <CodeBlock
      samples={[
        {
          label: 'Payload before encryption',
          language: 'json',
          code: `{
  "externalUserId": "user_123",
  "endpoint": "https://fcm.googleapis.com/fcm/send/…"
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
        without it, every device of the user in this app is.
      </p>
    </Prose>

    <DocHeading id="api-send" />
    <Endpoint method="POST" path="/push/send" />
    <CodeBlock
      samples={[
        {
          label: 'Payload before encryption',
          language: 'json',
          code: `{
  "notification": {
    "title": "Build #512 passed",
    "body": "main is green again.",
    "click_action": "https://ci.example.com/builds/512",
    "data": { "buildId": 512 }
  },
  "targets": { "externalUserIds": ["user_123"] },
  "scheduledAt": "2026-05-25T14:30:00Z"
}`,
        },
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
              The <DocLink to="payload-fields">notification fields</DocLink>.{' '}
              <code className={mono}>title</code> is required unless{' '}
              <code className={mono}>silent</code> is <code className={mono}>true</code>.
            </>
          ),
        },
        {
          name: 'targets.externalUserIds',
          type: 'string[]',
          children: 'User ids to send to. Omit or leave empty for every active device.',
        },
        {
          name: 'scheduledAt',
          type: 'string',
          children: (
            <>
              ISO 8601 time to send at. See{' '}
              <DocLink to="scheduling">scheduled notifications</DocLink>.
            </>
          ),
        },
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

{ "logId": 99231, "status": "FAILED", "errorMessage": "SW_PROCESS_ERROR: …" }`,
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
        Not encrypted and not authenticated. <code>logId</code> is the{' '}
        <code>notificationLogId</code> from the push payload; <code>status</code> is{' '}
        <code>DELIVERED</code> or <code>FAILED</code>.
      </p>
    </Prose>

    <DocHeading id="api-health" />
    <Endpoint method="GET" path="/health" />
    <Prose>
      <p>
        Reports the database, Redis, the push queue counts and the scheduler.{' '}
        <code>data.status</code> is <code>ok</code> or <code>degraded</code>. It is not rate
        limited, so point your uptime monitor at it.
      </p>
    </Prose>
    <Callout title="Dashboard routes are not part of the public API">
      The routes the dashboard uses (apps, members, history, cron jobs) use a signed-in session and
      can change between releases. Build integrations on the routes above.
    </Callout>
  </DocSection>
);
