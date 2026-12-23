import React from 'react';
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
import { CLOUD_API } from '@/features/docs/docsNav';

const SIGNATURES = `function initNotificationClient(options: InitOptions): NotificationClient;

interface InitOptions {
  appId: string;
  publicKey: string;
  baseUrl?: string; // default '${CLOUD_API}'
}

class NotificationClient {
  constructor(options: InitOptions);
  registerDevice(options: RegisterDeviceOptions): Promise<void>;
  unregisterDevice(externalUserId: string): Promise<void>;
  onMessage(callback: (payload: NotificationPayload) => void): void;
  onBackgroundMessage(callback: (payload: NotificationPayload) => void): void;
  onSilentMessage(callback: (data: Record<string, any>) => void): void;
}

interface RegisterDeviceOptions {
  externalUserId: string;
  serviceWorkerPath?: string;  // default '/push-sw.js'
  serviceWorkerScope?: string; // default '/'
}

// Declared type of callback payloads (not exported by the package)
interface NotificationPayload {
  title: string;
  body?: string;
  icon?: string;
  image?: string;
  click_action?: string;
  data?: Record<string, any> | string;
  silent?: boolean;
}`;

export const ClientSdk: React.FC = () => (
  <DocSection id="client-sdk">
    <Prose>
      <p>
        The browser half of <code>vibe-message</code>. It subscribes the browser, registers it as a
        device for one of your users and passes incoming messages to your code. It needs the{' '}
        <DocLink to="service-worker">service worker</DocLink> to be served from your site.
      </p>
    </Prose>

    <DocHeading id="client-init" />
    <CodeBlock
      samples={{
        label: 'notifications.ts',
        language: 'ts',
        code: `import { initNotificationClient } from 'vibe-message';

export const client = initNotificationClient({
  appId: 'app_your_app_id',
  publicKey: 'your-public-key',
  // baseUrl: 'https://push.example.com/api', // self-hosted installs only
});`,
      }}
    />
    <OptionTable
      caption="initNotificationClient options"
      showDefault
      rows={[
        {
          name: 'appId',
          type: 'string',
          required: true,
          children: 'Your app’s App ID. Sent in clear with every request.',
        },
        {
          name: 'publicKey',
          type: 'string',
          required: true,
          children: (
            <>
              Your app’s public key from the dashboard. It encrypts registration requests and is
              checked by the server. It is <strong>not</strong> the VAPID key: the client fetches
              that from <M>GET /sdk/vapid-public-key</M> itself.
            </>
          ),
        },
        {
          name: 'baseUrl',
          type: 'string',
          def: CLOUD_API,
          children: (
            <>
              API root including <M>/api</M> and without a trailing slash. Set it only for a
              self-hosted install. It is also handed to the service worker.
            </>
          ),
        },
      ]}
    />
    <Prose>
      <p>
        The constructor does no network work. It only adds a <code>message</code> listener to{' '}
        <code>navigator.serviceWorker</code> (when the browser has service workers), so callbacks
        you register work even before this browser is registered. Create one client per page, as
        early as possible (at module load rather than in an effect), and reuse it; every extra
        instance adds another listener with its own callbacks.
      </p>
      <p>
        Don’t create it during server-side rendering: the constructor reads <code>navigator</code>.
      </p>
    </Prose>

    <DocHeading id="client-register" />
    <CodeBlock
      samples={{
        label: 'register.ts',
        language: 'ts',
        code: `button.addEventListener('click', async () => {
  try {
    await client.registerDevice({
      externalUserId: String(currentUser.id),
      // serviceWorkerPath: '/push-sw.js', // default
      // serviceWorkerScope: '/',          // default
    });
    button.textContent = 'Notifications on';
  } catch (err) {
    showError((err as Error).message); // e.g. "Notification permission denied"
  }
});`,
      }}
    />
    <OptionTable
      caption="registerDevice options"
      showDefault
      rows={[
        {
          name: 'externalUserId',
          type: 'string',
          required: true,
          children: (
            <>
              Your id for the signed-in user. Must be a non-empty string; numbers are rejected by
              the API (<M>externalUserId is required</M>), so convert with <M>String(id)</M>. Ids
              are case-sensitive.
            </>
          ),
        },
        {
          name: 'serviceWorkerPath',
          type: 'string',
          def: '/push-sw.js',
          children: (
            <>
              URL of the worker file. The SDK appends <M>?baseUrl=…</M> (or <M>&amp;baseUrl=…</M> if
              the path already has a query).
            </>
          ),
        },
        {
          name: 'serviceWorkerScope',
          type: 'string',
          def: '/',
          children:
            'Scope to register the worker with. It must be at or below the worker’s folder.',
        },
      ]}
    />
    <Prose>
      <p>
        It resolves with nothing once the device is saved. It is safe to call on every sign-in or
        page load: the same user in the same browser updates the existing device (new subscription
        keys and time zone, reactivated if it was inactive) instead of adding one.
      </p>
    </Prose>

    <DocHeading id="client-register-steps" />
    <Prose>
      <ol>
        <li>
          Checks for <code>navigator.serviceWorker</code>, <code>window.PushManager</code> and{' '}
          <code>window.Notification</code>.
        </li>
        <li>
          If <code>Notification.permission</code> isn’t <code>granted</code>, calls{' '}
          <code>Notification.requestPermission()</code>. Anything but <code>granted</code>{' '}
          (including closing the prompt) stops here.
        </li>
        <li>
          Registers the service worker. If that throws, it unregisters every service worker of your
          origin, waits 500 ms and retries once with a cache-busting parameter.
        </li>
        <li>If the worker is still installing, waits for it to activate (at most 5 seconds).</li>
        <li>
          Fetches the VAPID public key from <code>GET /sdk/vapid-public-key</code> (once per client
          instance).
        </li>
        <li>
          Subscribes with <code>userVisibleOnly: true</code>. If the browser already holds a
          subscription made with a different VAPID key, it unsubscribes it and subscribes again.
        </li>
        <li>
          Reads the subscription’s <code>p256dh</code> and <code>auth</code> keys and the time zone
          from <code>Intl.DateTimeFormat().resolvedOptions().timeZone</code> (<code>UTC</code> if
          unavailable).
        </li>
        <li>
          Posts <code>{'{ publicKey, externalUserId, subscription, timezone }'}</code>, encrypted
          with your public key, to <code>POST /sdk/register-device</code>.
        </li>
      </ol>
      <p>
        A new device records the moment it was created as its drip anchor date; re-registering an
        existing device keeps it (see <DocLink to="drip-timing">drip timing</DocLink>).
      </p>
    </Prose>

    <DocHeading id="client-register-errors" />
    <SimpleTable
      caption="registerDevice errors"
      headers={['Error message', 'Cause']}
      rows={[
        [
          'Service workers are not supported in this browser',
          'No navigator.serviceWorker: an old browser, a private window in some browsers, or a page that isn’t HTTPS.',
        ],
        [
          'Push notifications are not supported in this browser',
          'No PushManager or Notification API, e.g. Safari on iOS outside an installed Home Screen app.',
        ],
        [
          'Notification permission denied',
          'The user blocked notifications or closed the prompt. The browser won’t ask again once blocked.',
        ],
        [
          'Failed to get VAPID public key',
          'The API answered without a key. A network failure here throws the browser’s own TypeError instead.',
        ],
        [
          'Push subscription is missing encryption keys',
          'The browser returned a subscription without p256dh or auth keys.',
        ],
        [
          'The API’s message, e.g. App not found',
          <>
            The registration request failed: unknown or switched-off app (<M>App not found</M>),
            wrong public key (<M>Invalid payload encryption</M>), bad input (
            <M>externalUserId is required</M>). See <DocLink to="api-register">the route</DocLink>.
          </>,
        ],
        [
          'Browser errors (DOMException)',
          'Thrown unchanged from register() or subscribe(): SecurityError for a bad worker URL or scope, AbortError when the push service refuses (some privacy browsers disable push).',
        ],
      ]}
    />

    <DocHeading id="client-messages" />
    <CodeBlock
      samples={{
        label: 'listeners.ts',
        language: 'ts',
        code: `// A tab of your site is visible: no system notification is shown.
client.onMessage((payload) => {
  showToast(payload.body ? \`\${payload.title}: \${payload.body}\` : payload.title);
});

// The reader clicked a notification (see the caveat below).
client.onBackgroundMessage((payload) => {
  const data = payload as unknown as { click_action: string; [key: string]: unknown };
  analytics.track('push_opened', { url: data.click_action });
});

// A silent push: data only.
client.onSilentMessage((data) => {
  if (data.type === 'REFRESH_CHAT') refetchChat(data.chatId);
});`,
      }}
    />
    <OptionTable
      label="Method"
      caption="Message callbacks"
      rows={[
        {
          name: 'onMessage(cb)',
          type: 'void',
          children: (
            <>
              A push arrived while a tab of your site was visible or focused. <M>payload</M> has{' '}
              <M>title</M> (default <M>Notification</M>), <M>body</M> (default empty), <M>icon</M>{' '}
              (default <M>/icon.png</M>) and <M>data</M> (parsed). <M>image</M> and{' '}
              <M>click_action</M> are not passed. Without this callback the reader sees nothing.
            </>
          ),
        },
        {
          name: 'onBackgroundMessage(cb)',
          type: 'void',
          children: (
            <>
              The reader clicked a notification. Despite the declared type, the argument is the
              notification’s data object: <M>click_action</M> plus your custom data keys, with no
              title or body.
            </>
          ),
        },
        {
          name: 'onSilentMessage(cb)',
          type: 'void',
          children: (
            <>
              A silent push arrived. Receives your custom <M>data</M> as an object. Every open tab
              of your site gets it.
            </>
          ),
        },
      ]}
    />
    <Callout title="One callback of each kind, and click timing">
      Each method stores a single callback; calling it again replaces the previous one.{' '}
      <M>onBackgroundMessage</M> is reliable only when a tab is already open on the{' '}
      <M>click_action</M> URL. When the click navigates a tab or opens a new window, the message is
      posted before your page has loaded and may be lost, so put anything you need in the URL itself
      (for example <M>/orders/1042?from=push</M>).
    </Callout>

    <DocHeading id="client-unregister" />
    <CodeBlock
      samples={{
        label: 'sign-out.ts',
        language: 'ts',
        code: `async function signOut() {
  try {
    await client.unregisterDevice(String(currentUser.id)); // before clearing the session
  } finally {
    await api.logout();
  }
}`,
      }}
    />
    <Prose>
      <p>
        <code>unregisterDevice(externalUserId)</code> takes the same user id you registered with. It
        looks through your origin’s service worker registrations, takes the first push subscription
        it finds, unsubscribes it in the browser, and posts{' '}
        <code>{'{ externalUserId, endpoint }'}</code> to <code>POST /sdk/unregister-device</code>.
        The server deactivates that user’s device with that endpoint; their other browsers keep
        working.
      </p>
      <ul>
        <li>
          If the browser has no subscription left (site data cleared, permission revoked), no
          endpoint is sent and the server deactivates <strong>every</strong> device of that user in
          the app.
        </li>
        <li>
          The browser subscription is removed before the request, so it is gone even if the request
          fails. The method rejects with the API’s message in that case.
        </li>
        <li>Calling it does not need notification permission and shows no prompt.</li>
      </ul>
    </Prose>

    <DocHeading id="client-reference" />
    <CodeBlock samples={{ label: 'Type signatures', language: 'ts', code: SIGNATURES }} />
  </DocSection>
);
