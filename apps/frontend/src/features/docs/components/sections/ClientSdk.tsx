import React from 'react';
import { Callout, CodeBlock } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  OptionTable,
  Prose,
} from '@/features/docs/components/DocBlocks';
import { CLOUD_API } from '@/features/docs/docsNav';

const mono = 'font-mono text-xs';

export const ClientSdk: React.FC = () => (
  <DocSection id="client-sdk">
    <Prose>
      <p>
        The browser half of <code>vibe-message</code>. It subscribes the browser, registers it as a
        device for one of your users and passes incoming messages to your code. It needs the service
        worker from the previous section.
      </p>
    </Prose>

    <DocHeading id="client-init" />
    <CodeBlock
      samples={{
        label: 'notifications.ts',
        language: 'ts',
        code: `import { initNotificationClient } from 'vibe-message';

const client = initNotificationClient({
  appId: 'app_your_app_id',
  publicKey: 'your-public-key',
  // baseUrl: 'https://push.example.com/api', // only for self-hosted installs
});`,
      }}
    />
    <OptionTable
      caption="initNotificationClient options"
      rows={[
        { name: 'appId', type: 'string', required: true, children: 'Your app’s App ID.' },
        {
          name: 'publicKey',
          type: 'string',
          required: true,
          children:
            'Your app’s public key from the dashboard. This is not the VAPID key: the client fetches that from the server by itself.',
        },
        {
          name: 'baseUrl',
          type: 'string',
          children: (
            <>
              API root, including <code className={mono}>/api</code>. Defaults to{' '}
              <code className={mono}>{CLOUD_API}</code>. Set it only for a self-hosted install.
            </>
          ),
        },
      ]}
    />
    <Prose>
      <p>
        Create one client per page, early, and reuse it. Creating it starts listening for messages
        from the service worker, so your callbacks work even before the user registers.
      </p>
    </Prose>

    <DocHeading id="client-register" />
    <CodeBlock
      samples={{
        label: 'register.ts',
        language: 'ts',
        code: `try {
  await client.registerDevice({
    externalUserId: currentUser.id,
    // serviceWorkerPath: '/push-sw.js', // default
    // serviceWorkerScope: '/',          // default
  });
} catch (err) {
  // e.g. "Notification permission denied"
  console.warn('Push not enabled:', (err as Error).message);
}`,
      }}
    />
    <OptionTable
      caption="registerDevice options"
      rows={[
        {
          name: 'externalUserId',
          type: 'string',
          required: true,
          children:
            'Your own id for the signed-in user (a database id, an email, anything stable). Notifications are targeted by this value.',
        },
        {
          name: 'serviceWorkerPath',
          type: 'string',
          children: (
            <>
              URL of the service worker file. Default <code className={mono}>/push-sw.js</code>.
            </>
          ),
        },
        {
          name: 'serviceWorkerScope',
          type: 'string',
          children: (
            <>
              Service worker scope. Default <code className={mono}>/</code>.
            </>
          ),
        },
      ]}
    />
    <Prose>
      <p>
        <code>registerDevice</code> returns once the device is saved. Along the way it:
      </p>
      <ol>
        <li>checks that the browser supports service workers, push and notifications;</li>
        <li>asks for notification permission, unless it was already granted;</li>
        <li>registers the service worker and waits for it to activate;</li>
        <li>
          fetches the server’s VAPID key and subscribes (replacing an old subscription made with a
          different key);
        </li>
        <li>
          sends the subscription and the browser’s time zone, encrypted with your public key. The
          time zone is what <DocLink to="drip">drip campaigns</DocLink> use.
        </li>
      </ol>
      <p>
        It throws an <code>Error</code> when any step fails, with messages such as{' '}
        <code>Notification permission denied</code> or{' '}
        <code>Push notifications are not supported in this browser</code>. Calling it again for the
        same user in the same browser updates the existing device rather than adding a new one, so
        it is safe to call on every sign-in.
      </p>
    </Prose>

    <DocHeading id="client-messages" />
    <CodeBlock
      samples={{
        label: 'listeners.ts',
        language: 'ts',
        code: `// Your site is open and visible: no system notification is shown.
client.onMessage((payload) => {
  showToast(\`\${payload.title}: \${payload.body}\`);
});

// The reader clicked a notification and your site was opened or focused.
client.onBackgroundMessage((data) => {
  console.log('Opened from a notification', data);
});

// A silent push: data only, nothing shown.
client.onSilentMessage((data) => {
  if (data.type === 'REFRESH_CHAT') refetchChat(data.chatId);
});`,
      }}
    />
    <OptionTable
      label="Callback"
      caption="Message callbacks"
      rows={[
        {
          name: 'onMessage',
          type: '(payload) => void',
          children: (
            <>
              A push arrived while a tab of your site was visible.{' '}
              <code className={mono}>payload</code> has <code className={mono}>title</code>,{' '}
              <code className={mono}>body</code>, <code className={mono}>icon</code> and your custom{' '}
              <code className={mono}>data</code>. If you don’t handle it, the reader sees nothing.
            </>
          ),
        },
        {
          name: 'onBackgroundMessage',
          type: '(data) => void',
          children: (
            <>
              The reader clicked a notification. Receives the notification’s data: your custom data
              fields plus <code className={mono}>click_action</code>.
            </>
          ),
        },
        {
          name: 'onSilentMessage',
          type: '(data) => void',
          children: (
            <>
              A silent push arrived. Receives your custom <code className={mono}>data</code> object.
              Every open tab of your site gets it.
            </>
          ),
        },
      ]}
    />
    <Callout title="One callback of each kind">
      Each method stores a single callback; calling it again replaces the previous one.{' '}
      <code className={mono}>onBackgroundMessage</code> is reliable when a tab is already open on
      the <code className={mono}>click_action</code> URL. When the click navigates a tab or opens a
      new window, the page can load after the message was sent, so put anything you must not lose in
      the URL itself.
    </Callout>

    <DocHeading id="client-unregister" />
    <CodeBlock
      samples={{
        label: 'sign-out.ts',
        language: 'ts',
        code: `async function signOut() {
  await client.unregisterDevice(currentUser.id); // before you clear the session
  await api.logout();
}`,
      }}
    />
    <Prose>
      <p>
        <code>unregisterDevice(externalUserId)</code> takes the same user id you registered with. It
        unsubscribes this browser and deactivates its device, so the user stops getting
        notifications here while their other browsers keep working.
      </p>
      <p>
        If this browser has no push subscription left (for example the user cleared site data), the
        server can’t tell which device it was and deactivates <strong>all</strong> of that user’s
        devices for the app.
      </p>
    </Prose>

    <DocHeading id="client-reference" />
    <OptionTable
      label="Method"
      caption="Client SDK methods"
      rows={[
        {
          name: 'initNotificationClient(options)',
          type: 'NotificationClient',
          children: 'Creates a client. Options: appId, publicKey, baseUrl.',
        },
        {
          name: 'registerDevice(options)',
          type: 'Promise<void>',
          children: 'Asks permission, subscribes and registers this browser for a user.',
        },
        {
          name: 'unregisterDevice(externalUserId)',
          type: 'Promise<void>',
          children: 'Unsubscribes this browser and deactivates its device.',
        },
        { name: 'onMessage(cb)', type: 'void', children: 'Pushes received while visible.' },
        {
          name: 'onBackgroundMessage(cb)',
          type: 'void',
          children: 'Notification clicks.',
        },
        { name: 'onSilentMessage(cb)', type: 'void', children: 'Silent data pushes.' },
      ]}
    />
  </DocSection>
);
