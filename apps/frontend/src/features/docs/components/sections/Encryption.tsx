import React from 'react';
import { Callout, CodeBlock } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  M,
  Prose,
  SimpleTable,
} from '@/features/docs/components/DocBlocks';
import { CLOUD_API } from '@/features/docs/docsNav';

const NODE_SEND = `// npm install crypto-js
import CryptoJS from 'crypto-js';

const encrypt = (body: unknown, key: string) =>
  CryptoJS.AES.encrypt(JSON.stringify(body), key).toString();

const res = await fetch('${CLOUD_API}/push/send', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    appId: process.env.VIBE_APP_ID,
    payload: encrypt(
      {
        notification: { title: 'Build #512 passed', body: 'main is green again.' },
        targets: { externalUserIds: ['user_123'] },
      },
      process.env.VIBE_SECRET_KEY!
    ),
  }),
});

const json = await res.json();
if (!json.success) throw new Error(\`\${json.errorCode}: \${json.message}\`);
console.log(json.data.notificationId);`;

const NODE_REGISTER = `// Registering a device without the client SDK (for example from a custom service worker setup)
const sub = await registration.pushManager.subscribe({
  userVisibleOnly: true,
  applicationServerKey: vapidPublicKey, // from GET /sdk/vapid-public-key
});

await fetch('${CLOUD_API}/sdk/register-device', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    appId: APP_ID,
    payload: CryptoJS.AES.encrypt(
      JSON.stringify({
        publicKey: PUBLIC_KEY,
        externalUserId: 'user_123',
        subscription: sub.toJSON(), // { endpoint, keys: { p256dh, auth } }
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
      PUBLIC_KEY
    ).toString(),
  }),
});`;

const PYTHON = `# pip install cryptography requests
import base64, hashlib, json, os
import requests
from cryptography.hazmat.primitives import padding
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

def encrypt(body: dict, key: str) -> str:
    """Same output as CryptoJS.AES.encrypt(JSON.stringify(body), key).toString()."""
    salt = os.urandom(8)
    derived, block = b"", b""
    while len(derived) < 48:  # EVP_BytesToKey, MD5, one round: 32-byte key + 16-byte IV
        block = hashlib.md5(block + key.encode() + salt).digest()
        derived += block
    padder = padding.PKCS7(128).padder()
    data = padder.update(json.dumps(body).encode()) + padder.finalize()
    enc = Cipher(algorithms.AES(derived[:32]), modes.CBC(derived[32:48])).encryptor()
    return base64.b64encode(b"Salted__" + salt + enc.update(data) + enc.finalize()).decode()

def decrypt(text: str, key: str) -> dict:
    raw = base64.b64decode(text)
    assert raw[:8] == b"Salted__"
    salt, body = raw[8:16], raw[16:]
    derived, block = b"", b""
    while len(derived) < 48:
        block = hashlib.md5(block + key.encode() + salt).digest()
        derived += block
    dec = Cipher(algorithms.AES(derived[:32]), modes.CBC(derived[32:48])).decryptor()
    unpadder = padding.PKCS7(128).unpadder()
    plain = unpadder.update(dec.update(body) + dec.finalize()) + unpadder.finalize()
    return json.loads(plain)

res = requests.post("${CLOUD_API}/push/send", json={
    "appId": os.environ["VIBE_APP_ID"],
    "payload": encrypt({
        "notification": {"title": "Build #512 passed", "body": "main is green again."},
        "targets": {"externalUserIds": ["user_123"]},
    }, os.environ["VIBE_SECRET_KEY"]),
}, timeout=10)
res.raise_for_status()
print(res.json()["data"]["notificationId"])`;

const SHELL = `# OpenSSL produces the same format (-md md5 matters: newer OpenSSL defaults to SHA-256)
BODY='{"notification":{"title":"Deploy finished"}}'
PAYLOAD=$(printf '%s' "$BODY" | openssl enc -aes-256-cbc -salt -md md5 -base64 -A -pass "pass:$VIBE_SECRET_KEY" 2>/dev/null)

curl -sS ${CLOUD_API}/push/send \\
  -H 'Content-Type: application/json' \\
  -d "{\\"appId\\":\\"$VIBE_APP_ID\\",\\"payload\\":\\"$PAYLOAD\\"}"`;

export const Encryption: React.FC = () => (
  <DocSection id="encryption">
    <Prose>
      <p>Three different kinds of encryption are involved, each with its own key:</p>
    </Prose>
    <SimpleTable
      caption="Encryption layers"
      headers={['Layer', 'Key', 'Protects']}
      rows={[
        [
          'Request bodies',
          "The app's public key (device calls) or secret key (sends)",
          'Request contents between your code and the gateway, and proves a send came from you.',
        ],
        [
          'Stored payloads',
          <>
            <M>VIBE_SYSTEM_KEY</M> of the installation
          </>,
          'Notification titles, bodies and data in the database.',
        ],
        [
          'Web Push',
          'Keys created by each browser, plus the VAPID key pair',
          'The message on its way through Google, Mozilla, Apple or Microsoft.',
        ],
      ]}
    />

    <DocHeading id="enc-transit" />
    <Prose>
      <p>
        <code>/sdk/register-device</code>, <code>/sdk/unregister-device</code> and{' '}
        <code>/push/send</code> take a body of the form{' '}
        <code>{'{ "appId": "app_…", "payload": "<ciphertext>" }'}</code>. The ciphertext is the JSON
        request encrypted with <code>CryptoJS.AES.encrypt(json, key)</code>, the OpenSSL passphrase
        format:
      </p>
      <ul>
        <li>
          Base64 of <code>Salted__</code>, an 8-byte random salt and the ciphertext. It always
          starts with <code>U2FsdGVkX1</code>.
        </li>
        <li>
          AES-256-CBC with PKCS#7 padding. Key and IV are derived from the passphrase and salt with
          OpenSSL&apos;s <code>EVP_BytesToKey</code>: MD5, one iteration, 32 bytes of key then 16
          bytes of IV.
        </li>
        <li>The passphrase is the key string exactly as the dashboard shows it.</li>
      </ul>
      <p>
        The gateway looks the app up by <code>appId</code>, decrypts with the matching key and
        answers <code>payload.invalid-encryption</code> (400) when the result is not valid JSON.
      </p>
    </Prose>
    <SimpleTable
      caption="Which key encrypts which route"
      headers={['Route', 'Key', 'Plaintext']}
      rows={[
        [
          <M key="r">/sdk/register-device</M>,
          'Public key',
          <M key="p">{'{ publicKey, externalUserId, subscription, timezone? }'}</M>,
        ],
        [
          <M key="r">/sdk/unregister-device</M>,
          'Public key',
          <M key="p">{'{ externalUserId, endpoint? }'}</M>,
        ],
        [
          <M key="r">/push/send</M>,
          'Secret key',
          <M key="p">{'{ notification, targets?, scheduledAt? }'}</M>,
        ],
      ]}
    />
    <Callout title="What this does and does not protect">
      The public key ships in your page, so encrypting device calls with it only keeps casual
      readers out of request logs; anyone can register a device for your app. The secret key never
      leaves your server, so a body that decrypts with it is the proof that a send is genuine. There
      is no other authentication on <M>/push/send</M>. TLS (HTTPS) protects all of it in transit as
      usual.
    </Callout>

    <DocHeading id="enc-node" />
    <Prose>
      <p>
        In Node.js (or Deno and Bun), <code>crypto-js</code> produces the exact format. This is what
        the server SDK does internally.
      </p>
    </Prose>
    <CodeBlock
      maxHeight={520}
      samples={[
        { label: 'Send', language: 'ts', code: NODE_SEND },
        { label: 'Register a device', language: 'ts', code: NODE_REGISTER },
      ]}
    />

    <DocHeading id="enc-python" />
    <Prose>
      <p>
        Other languages only need AES-CBC and MD5. This Python version is compatible in both
        directions; Go, PHP, Ruby and Java ports follow the same steps.
      </p>
    </Prose>
    <CodeBlock
      maxHeight={560}
      samples={[
        { label: 'Python', language: 'py', code: PYTHON },
        { label: 'Shell (OpenSSL)', language: 'bash', code: SHELL },
      ]}
    />

    <DocHeading id="enc-rest" />
    <Prose>
      <p>
        Every notification is stored in <code>notifications.payload_json</code> as CryptoJS
        ciphertext under the installation&apos;s <code>VIBE_SYSTEM_KEY</code>. The gateway encrypts
        on write and the worker decrypts just before sending, so the database, its backups and its
        replicas never hold titles or bodies in clear text. Drip steps, device subscriptions and
        cron-job settings are not encrypted.
      </p>
      <ul>
        <li>
          When the gateway starts, it encrypts any notification rows that older versions stored as
          plain JSON.
        </li>
        <li>
          The History tab&apos;s payload preview shows both the stored ciphertext and the decrypted
          payload, so you can check this.
        </li>
        <li>
          The gateway and worker must use the same key. On a self-hosted install, set your own{' '}
          <code>VIBE_SYSTEM_KEY</code> before the first start and never change it afterwards.
        </li>
      </ul>
    </Prose>
    <Callout tone="bad" title="Changing VIBE_SYSTEM_KEY later">
      Rows encrypted with the old key can no longer be read. Their payload previews fail, and a
      scheduled notification that is still waiting goes out with the title
      &ldquo;Notification&rdquo; and the ciphertext as its body.
    </Callout>

    <DocHeading id="enc-push" />
    <Prose>
      <p>
        The last leg uses the browser&apos;s own Web Push encryption (RFC 8291, aes128gcm). When a
        browser subscribes, it creates a key pair (<code>p256dh</code>) and a secret (
        <code>auth</code>) that only it knows. The worker encrypts every message with them, so
        Google, Mozilla, Apple and Microsoft only relay bytes they cannot read.
      </p>
      <p>
        Each request to a push service is also signed with the installation&apos;s VAPID key pair
        (RFC 8292). The browser remembers the public key it subscribed with, which is why the
        gateway and worker must share the same pair: see{' '}
        <DocLink to="config-vapid">VAPID keys</DocLink>.
      </p>
    </Prose>
  </DocSection>
);
