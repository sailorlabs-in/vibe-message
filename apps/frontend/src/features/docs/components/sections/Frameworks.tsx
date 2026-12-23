import React from 'react';
import { Callout, CodeBlock } from '@/components/ui';
import { DocHeading, DocLink, DocSection, Prose } from '@/features/docs/components/DocBlocks';

const VANILLA = `// src/push.ts (bundled by Vite, webpack, esbuild or similar)
import { initNotificationClient } from 'vibe-message';

const push = initNotificationClient({
  appId: 'app_xxxxxxxxxxxxxxxx',
  publicKey: 'sk_your_public_key',
});

// Messages that arrive while this page is visible or focused
push.onMessage((n) => showBanner(n.title, n.body));

const button = document.querySelector<HTMLButtonElement>('#enable-push')!;
const userId = document.body.dataset.userId!; // your own user id

button.addEventListener('click', async () => {
  button.disabled = true;
  try {
    await push.registerDevice({ externalUserId: userId });
    button.textContent = 'Notifications are on';
  } catch (err) {
    button.disabled = false;
    button.textContent = Notification.permission === 'denied'
      ? 'Notifications are blocked in this browser'
      : 'Try again';
    console.error(err);
  }
});

function showBanner(title: string, body?: string) {
  // render it however your page shows messages
}`;

const PROVIDER_BODY = `interface PushApi {
  enable: (userId: string) => Promise<void>;
  disable: (userId: string) => Promise<void>;
}

const PushContext = createContext<PushApi | null>(null);

function createClient() {
  const c = initNotificationClient({ appId: APP_ID, publicKey: PUBLIC_KEY });
  c.onMessage((p) => toast(p.body ? \`\${p.title}: \${p.body}\` : p.title));
  return c;
}

export function PushProvider({ children }: { children: ReactNode }) {
  // One client per page, created in the browser on first use
  const client = useRef<NotificationClient | null>(null);
  const get = () => (client.current ??= createClient());

  // Listen for foreground messages as soon as the app loads
  useEffect(() => void get(), []);

  const api = useMemo<PushApi>(
    () => ({
      enable: (userId) => get().registerDevice({ externalUserId: userId }),
      disable: (userId) => get().unregisterDevice(userId),
    }),
    []
  );

  return <PushContext.Provider value={api}>{children}</PushContext.Provider>;
}

export function usePush() {
  const ctx = useContext(PushContext);
  if (!ctx) throw new Error('usePush must be used inside <PushProvider>');
  return ctx;
}`;

const IMPORTS = `import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { initNotificationClient, type NotificationClient } from 'vibe-message';
import toast from 'react-hot-toast'; // or any toast library`;

const TOGGLE = `'use client'; // Next.js only, harmless elsewhere

import { useEffect, useState } from 'react';
import { usePush } from './push-provider';

export function NotificationsToggle({ userId }: { userId: string }) {
  const push = usePush();
  const [permission, setPermission] = useState<NotificationPermission>('default');

  useEffect(() => {
    if (!('Notification' in window)) return setPermission('denied');
    setPermission(Notification.permission);
    // Allowed on an earlier visit: refresh the registration quietly
    if (Notification.permission === 'granted') push.enable(userId).catch(() => {});
  }, [push, userId]);

  if (permission === 'granted') return null;

  return (
    <button
      disabled={permission === 'denied'}
      onClick={async () => {
        try {
          await push.enable(userId);
          setPermission('granted');
        } catch {
          setPermission(Notification.permission);
        }
      }}
    >
      {permission === 'denied' ? 'Notifications are blocked' : 'Enable notifications'}
    </button>
  );
}`;

const VUE = `// src/composables/usePush.ts
import { onMounted, ref } from 'vue';
import { initNotificationClient, type NotificationClient } from 'vibe-message';

let client: NotificationClient | null = null;
const lastMessage = ref<{ title: string; body?: string } | null>(null);

function getClient() {
  if (!client) {
    client = initNotificationClient({
      appId: import.meta.env.VITE_VIBE_APP_ID,
      publicKey: import.meta.env.VITE_VIBE_PUBLIC_KEY,
    });
    client.onMessage((n) => (lastMessage.value = { title: n.title, body: n.body }));
  }
  return client;
}

export function usePush() {
  // Create the client in the browser only (safe under Nuxt SSR too)
  onMounted(() => void getClient());

  return {
    lastMessage,
    enable: (userId: string) => getClient().registerDevice({ externalUserId: userId }),
    disable: (userId: string) => getClient().unregisterDevice(userId),
  };
}`;

const SIGN_OUT = `async function signOut(user: { id: string }) {
  try {
    // Only call this when this browser is subscribed (see the note below)
    if (Notification.permission === 'granted') await push.disable(user.id);
  } catch {
    // Never block sign-out on a push error
  }
  await auth.signOut();
}`;

const EXPRESS = `// server/notify.ts (Node 18 or later)
import express from 'express';
import { initServerClient } from 'vibe-message';

const vibe = initServerClient({
  appId: process.env.VIBE_APP_ID!,
  secretKey: process.env.VIBE_SECRET_KEY!, // never ship this to a browser
});

const app = express();
app.use(express.json());

app.post('/orders/:id/ship', requireUser, async (req, res) => {
  const order = await markShipped(req.params.id);

  try {
    const result = await vibe.notification({
      notificationData: {
        title: 'Your order is on its way',
        body: \`Order \${order.number} left the warehouse.\`,
        click_action: \`/orders/\${order.id}\`,
        data: { orderId: order.id },
      },
      externalUsers: [order.userId],
    });
    console.log('queued', result.notificationId);
  } catch (err) {
    // A failed push should not fail the order update
    console.error('push failed', err);
  }

  res.json(order);
});`;

const NEXT_ROUTE = `// app/api/notify/route.ts (runs on the server only)
import { initServerClient } from 'vibe-message';

const vibe = initServerClient({
  appId: process.env.VIBE_APP_ID!,
  secretKey: process.env.VIBE_SECRET_KEY!, // no NEXT_PUBLIC_ prefix
});

export async function POST(req: Request) {
  const { userId, title, body } = await req.json();
  // check the caller is allowed to notify userId here

  const result = await vibe.notification({
    notificationData: { title, body },
    externalUsers: [userId],
  });

  return Response.json({ notificationId: result.notificationId });
}`;

export const Frameworks: React.FC = () => (
  <DocSection id="frameworks">
    <Prose>
      <p>
        The client SDK is plain TypeScript with no framework dependency, so every integration has
        the same three parts: create one client per page in the browser, call{' '}
        <code>registerDevice</code> after the user opts in, and call <code>unregisterDevice</code>{' '}
        when they opt out or sign out. The server SDK runs in your backend only.
      </p>
      <p>
        In every framework, <code>push-sw.js</code> must be served from your site&apos;s root. Run{' '}
        <code>npx vibe-message init</code> in the project folder: it writes the file to{' '}
        <code>public/</code> when that folder exists, which is where Vite, Next.js, Nuxt and Create
        React App serve static files from.
      </p>
    </Prose>

    <DocHeading id="frameworks-vanilla" />
    <Prose>
      <p>
        The package ships ES module and CommonJS builds and imports <code>crypto-js</code>, so it is
        meant to go through a bundler. Ask for permission from a click: Safari and Firefox ignore
        permission prompts that are not triggered by a user gesture.
      </p>
    </Prose>
    <CodeBlock maxHeight={560} samples={{ label: 'push.ts', language: 'ts', code: VANILLA }} />

    <DocHeading id="frameworks-react" />
    <Prose>
      <p>
        Create the client once in a provider and expose two functions. The lazy <code>get()</code>{' '}
        makes the client exist before any child effect can call it, and the effect makes sure
        foreground messages are heard as soon as the app loads.
      </p>
    </Prose>
    <CodeBlock
      maxHeight={600}
      samples={[
        {
          label: 'PushProvider.tsx',
          language: 'tsx',
          code: `// src/push/PushProvider.tsx
${IMPORTS}

const APP_ID = import.meta.env.VITE_VIBE_APP_ID;
const PUBLIC_KEY = import.meta.env.VITE_VIBE_PUBLIC_KEY;

${PROVIDER_BODY}`,
        },
        {
          label: 'main.tsx',
          language: 'tsx',
          code: `// src/main.tsx
import { createRoot } from 'react-dom/client';
import { PushProvider } from './push/PushProvider';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <PushProvider>
    <App />
  </PushProvider>
);`,
        },
        { label: 'NotificationsToggle.tsx', language: 'tsx', code: TOGGLE },
      ]}
    />
    <Prose>
      <p>
        The App ID and public key are safe in client-side environment variables. The secret key is
        not: keep it in server-only variables, without the <code>VITE_</code> or{' '}
        <code>NEXT_PUBLIC_</code> prefix.
      </p>
    </Prose>

    <DocHeading id="frameworks-next" />
    <Prose>
      <p>
        With the App Router, the provider must be a client component, and the client must be created
        in an effect or event handler: <code>navigator</code> and <code>Notification</code> do not
        exist while the server renders. The root layout stays a server component and only wraps its
        children. The same <code>NotificationsToggle</code> from the React example works unchanged.
      </p>
    </Prose>
    <CodeBlock
      maxHeight={600}
      samples={[
        {
          label: 'app/push-provider.tsx',
          language: 'tsx',
          code: `// app/push-provider.tsx
'use client';

${IMPORTS}

const APP_ID = process.env.NEXT_PUBLIC_VIBE_APP_ID!;
const PUBLIC_KEY = process.env.NEXT_PUBLIC_VIBE_PUBLIC_KEY!;

${PROVIDER_BODY}`,
        },
        {
          label: 'app/layout.tsx',
          language: 'tsx',
          code: `// app/layout.tsx (stays a server component)
import type { ReactNode } from 'react';
import { PushProvider } from './push-provider';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <PushProvider>{children}</PushProvider>
      </body>
    </html>
  );
}`,
        },
      ]}
    />
    <Prose>
      <ul>
        <li>
          <code>public/push-sw.js</code> is served at <code>/push-sw.js</code>, the default path. If
          you set <code>basePath</code> in <code>next.config</code>, pass{' '}
          <code>serviceWorkerPath</code> and <code>serviceWorkerScope</code> with that prefix.
        </li>
        <li>
          With the Pages Router, create the provider in <code>_app.tsx</code>; the code is the same
          without the <code>&apos;use client&apos;</code> line.
        </li>
        <li>
          The open-source notification demo in the repository is a Next.js app that does exactly
          this.
        </li>
      </ul>
    </Prose>

    <DocHeading id="frameworks-vue" />
    <Prose>
      <p>
        A composable holds one shared client. Under Nuxt, keep the client out of server rendering by
        creating it in <code>onMounted</code> or a client-only plugin, and use{' '}
        <code>NUXT_PUBLIC_</code> runtime config instead of <code>import.meta.env</code>.
      </p>
    </Prose>
    <CodeBlock maxHeight={520} samples={{ label: 'usePush.ts', language: 'ts', code: VUE }} />

    <DocHeading id="frameworks-auth" />
    <Prose>
      <p>
        A device belongs to one external user id. Tie registration to your session, not to page
        loads:
      </p>
      <ul>
        <li>
          <strong>Opt-in.</strong> Call <code>registerDevice</code> from a button. If permission was
          already granted on an earlier visit, calling it again on sign-in is safe: the same user
          and endpoint update the existing device instead of adding one.
        </li>
        <li>
          <strong>Sign-out.</strong> Call <code>unregisterDevice(userId)</code> before you clear the
          session. It unsubscribes this browser and deactivates only this device.
        </li>
        <li>
          <strong>Which id.</strong> Use a stable id that never changes, such as your database
          primary key. Emails work, but a changed email leaves the old devices under the old id.
        </li>
      </ul>
    </Prose>
    <CodeBlock samples={{ label: 'sign-out', language: 'ts', code: SIGN_OUT }} />
    <Callout tone="signal" title="Unregistering from a browser that is not subscribed">
      <code className="font-mono text-xs">unregisterDevice</code> sends the endpoint of the first
      push subscription it finds. When the browser has none, it sends no endpoint, and the server
      then deactivates <strong>every</strong> device of that user for the app, on all browsers. Only
      call it from a browser you registered, as in the guard above.
    </Callout>
    <Callout title="Several people on one browser">
      Registering the same browser for a second user adds a second device for the same endpoint, and
      the first user keeps receiving notifications there until it is unregistered. Unregister on
      sign-out (see <DocLink to="client-unregister">unregister a device</DocLink>).
    </Callout>

    <DocHeading id="frameworks-backend" />
    <Prose>
      <p>
        Send from wherever the event happens in your backend. The call only queues the notification,
        so it returns quickly; still, treat it as a side effect that must not fail the main request.
        Python, Go and other languages can call the REST API directly (see{' '}
        <DocLink to="enc-python">encrypt without the SDK</DocLink>).
      </p>
    </Prose>
    <CodeBlock
      maxHeight={560}
      samples={[
        { label: 'Express', language: 'ts', code: EXPRESS },
        { label: 'Next.js route handler', language: 'ts', code: NEXT_ROUTE },
      ]}
    />
  </DocSection>
);
