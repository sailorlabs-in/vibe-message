import React from 'react';
import { Link } from 'react-router-dom';
import { Callout, CodeBlock } from '@/components/ui';
import { DocHeading, DocLink, DocSection, M, Prose } from '@/features/docs/components/DocBlocks';
import { INIT_SAMPLES, INSTALL_SAMPLES } from '@/features/docs/samples';

export const QuickStart: React.FC = () => (
  <DocSection id="quick-start">
    <Prose>
      <p>
        From nothing to a notification on your own screen in six steps. You need a site served over
        HTTPS (or <code>localhost</code>) and a Node.js 18+ backend. Other backends work too: see{' '}
        <DocLink to="enc-python">encrypt in Python</DocLink>.
      </p>
    </Prose>

    <DocHeading id="qs-account" />
    <Prose>
      <ol>
        <li>
          <Link to="/signup">Create an account</Link> and confirm your email address. Confirming
          approves the account; then sign in again so the dashboard picks up the new status.
        </li>
        <li>
          Open <strong>Apps</strong>, choose <strong>Create app</strong>, and give it a name.
        </li>
        <li>
          Copy the App ID, public key and secret key from the app’s overview. Put the secret key in
          your server’s environment, for example <code>VIBE_SECRET_KEY</code>.
        </li>
      </ol>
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
        Create the client once, then register the browser for the signed-in user. Pass your own user
        id as <code>externalUserId</code>: it is how you target this person later.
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

// Show your own message while the site is open and visible
push.onMessage((p) => alert(\`\${p.title}\\n\${p.body}\`));

// Call from a click handler, e.g. an "Enable notifications" button
export async function enablePush(userId: string) {
  await push.registerDevice({ externalUserId: userId });
}`,
      }}
    />
    <Callout title="Ask from a button, not on page load">
      <M>registerDevice</M> shows the browser’s permission prompt if permission hasn’t been granted
      yet. Firefox and Safari only show that prompt in response to a click or tap, and every browser
      treats an unprompted request on page load as a reason to block.
    </Callout>

    <DocHeading id="qs-send" />
    <Prose>
      <p>On your server, send to that user id:</p>
    </Prose>
    <CodeBlock
      samples={[
        {
          label: 'ES modules',
          language: 'ts',
          code: `import { initServerClient } from 'vibe-message';

const vibe = initServerClient({
  appId: process.env.VIBE_APP_ID!,
  secretKey: process.env.VIBE_SECRET_KEY!,
});

const { notificationId } = await vibe.notification({
  notificationData: {
    title: 'Your order has shipped',
    body: 'It should arrive on Thursday. Tap to track it.',
    click_action: 'https://shop.example.com/orders/1042',
  },
  externalUsers: ['user_123'],
});`,
        },
        {
          label: 'CommonJS',
          language: 'js',
          code: `const { initServerClient } = require('vibe-message');

const vibe = initServerClient({
  appId: process.env.VIBE_APP_ID,
  secretKey: process.env.VIBE_SECRET_KEY,
});

vibe
  .notification({
    notificationData: { title: 'Your order has shipped' },
    externalUsers: ['user_123'],
  })
  .then(({ notificationId }) => console.log('queued', notificationId));`,
        },
      ]}
    />
    <Prose>
      <p>
        No backend yet? You can also send a test from the app’s composer in the dashboard (see{' '}
        <DocLink to="dash-composer">sending from the dashboard</DocLink>).
      </p>
    </Prose>

    <DocHeading id="qs-verify" />
    <Prose>
      <ul>
        <li>
          Switch to another tab or minimise the browser: the notification appears within a few
          seconds. If the tab with your site is visible, no system notification appears; your{' '}
          <code>onMessage</code> callback runs instead.
        </li>
        <li>
          Open the app’s <strong>History</strong> tab and select the notification. Its device line
          should read <em>Delivered</em>.
        </li>
        <li>
          Nothing? The <strong>Subscribers</strong> tab should list an active device for{' '}
          <code>user_123</code>. If not, registration failed: check the browser console and{' '}
          <DocLink to="troubleshooting">troubleshooting</DocLink>.
        </li>
      </ul>
    </Prose>
  </DocSection>
);
