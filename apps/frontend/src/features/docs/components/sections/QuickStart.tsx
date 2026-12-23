import React from 'react';
import { Link } from 'react-router-dom';
import { Callout, CodeBlock } from '@/components/ui';
import { DocHeading, DocLink, DocSection, Prose } from '@/features/docs/components/DocBlocks';
import { INIT_SAMPLES, INSTALL_SAMPLES } from '@/features/docs/samples';

export const QuickStart: React.FC = () => (
  <DocSection id="quick-start">
    <Prose>
      <p>
        From zero to a notification on your own screen. Before you start,{' '}
        <Link to="/signup">create an account</Link>, wait for approval, then create an app in the
        dashboard and keep its App ID, public key and secret key at hand.
      </p>
    </Prose>

    <DocHeading id="qs-install" />
    <Prose>
      <p>
        One package holds both the browser client and the Node.js server client. Install it in your
        frontend, and in your backend if they are separate projects.
      </p>
    </Prose>
    <CodeBlock samples={INSTALL_SAMPLES} />

    <DocHeading id="qs-service-worker" />
    <Prose>
      <p>
        Run this in your frontend project root. It writes <code>push-sw.js</code> into your{' '}
        <code>public</code> folder, so the file is served from your site root at{' '}
        <code>/push-sw.js</code>. Details in <DocLink to="service-worker">service worker</DocLink>.
      </p>
    </Prose>
    <CodeBlock samples={INIT_SAMPLES} />

    <DocHeading id="qs-register" />
    <Prose>
      <p>
        Create the client once, then register the browser when a user is signed in. Pass your own
        user id as <code>externalUserId</code>: it is how you will target this person later.
      </p>
    </Prose>
    <CodeBlock
      samples={{
        label: 'notifications.ts',
        language: 'ts',
        code: `import { initNotificationClient } from 'vibe-message';

export const push = initNotificationClient({
  appId: 'app_your_app_id',
  publicKey: 'your-public-key',
});

// Call from a click handler, e.g. an "Enable notifications" button
export async function enablePush(userId: string) {
  await push.registerDevice({ externalUserId: userId });
}`,
      }}
    />
    <Callout title="Ask from a button, not on page load">
      <code className="font-mono text-xs">registerDevice</code> shows the browser’s permission
      prompt if it hasn’t been granted yet. Firefox and Safari only allow that prompt in response to
      a click or tap.
    </Callout>

    <DocHeading id="qs-send" />
    <Prose>
      <p>On your server, send to that user id with the secret key:</p>
    </Prose>
    <CodeBlock
      samples={{
        label: 'send.ts',
        language: 'ts',
        code: `import { initServerClient } from 'vibe-message';

const vibe = initServerClient({
  appId: process.env.VIBE_APP_ID!,
  secretKey: process.env.VIBE_SECRET_KEY!,
});

await vibe.notification({
  notificationData: {
    title: 'Your order has shipped',
    body: 'It should arrive on Thursday. Tap to track it.',
    click_action: 'https://shop.example.com/orders/1042',
  },
  externalUsers: ['user_123'],
});`,
      }}
    />
    <Prose>
      <p>
        Switch to another tab or minimise the browser and the notification appears within a few
        seconds. The app’s History tab shows it with a log line per device. If the tab with your
        site is open and visible, nothing pops up: the message goes to{' '}
        <DocLink to="client-messages">
          <code>onMessage</code>
        </DocLink>{' '}
        instead.
      </p>
    </Prose>
  </DocSection>
);
