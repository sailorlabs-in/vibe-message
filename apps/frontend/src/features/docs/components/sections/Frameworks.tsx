import React from 'react';
import { Callout, CodeBlock } from '@/components/ui';
import { DocHeading, DocLink, DocSection, Prose } from '@/features/docs/components/DocBlocks';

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

export const Frameworks: React.FC = () => (
  <DocSection id="frameworks">
    <Prose>
      <p>
        In a React app, create the client once in a provider and expose two functions: one to
        register the signed-in user, one to unregister them. The SDK touches browser APIs, so in
        Next.js the provider must be a client component and create the client in an effect.
      </p>
    </Prose>

    <DocHeading id="frameworks-provider" />
    <CodeBlock
      maxHeight={560}
      samples={[
        {
          label: 'React (Vite)',
          language: 'tsx',
          code: `// src/push/PushProvider.tsx
${IMPORTS}

const APP_ID = import.meta.env.VITE_VIBE_APP_ID;
const PUBLIC_KEY = import.meta.env.VITE_VIBE_PUBLIC_KEY;

${PROVIDER_BODY}`,
        },
        {
          label: 'Next.js (App Router)',
          language: 'tsx',
          code: `// app/push-provider.tsx
'use client';

${IMPORTS}

const APP_ID = process.env.NEXT_PUBLIC_VIBE_APP_ID!;
const PUBLIC_KEY = process.env.NEXT_PUBLIC_VIBE_PUBLIC_KEY!;

${PROVIDER_BODY}`,
        },
      ]}
    />
    <Prose>
      <p>
        The App ID and public key are safe in client-side environment variables. The secret key is
        not: keep it in server-only variables (no <code>VITE_</code> or <code>NEXT_PUBLIC_</code>{' '}
        prefix).
      </p>
    </Prose>

    <DocHeading id="frameworks-layout" />
    <CodeBlock
      samples={[
        {
          label: 'React (Vite)',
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
        {
          label: 'Next.js (App Router)',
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

    <DocHeading id="frameworks-auth" />
    <Prose>
      <p>
        Register when someone chooses to turn notifications on, and unregister before they sign out.
        If they granted permission in an earlier visit, register again quietly when their session
        loads: it updates the same device.
      </p>
    </Prose>
    <CodeBlock
      maxHeight={560}
      samples={{
        label: 'NotificationsToggle.tsx',
        language: 'tsx',
        code: `'use client'; // Next.js only

import { useEffect, useState } from 'react';
import { usePush } from './push-provider';

export function NotificationsToggle({ userId }: { userId: string }) {
  const push = usePush();
  const [permission, setPermission] = useState<NotificationPermission>('default');

  useEffect(() => {
    if (!('Notification' in window)) return setPermission('denied');
    setPermission(Notification.permission);
    // Already allowed earlier: refresh the registration silently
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
}

// On sign-out, before clearing the session:
//   await push.disable(user.id);`,
      }}
    />
    <Callout title="Several people on one browser">
      Registering the same browser for a second user adds a second device; the first user would keep
      getting notifications there. Always call <code className="font-mono text-xs">disable</code> on
      sign-out (see <DocLink to="client-unregister">unregister on sign-out</DocLink>).
    </Callout>
  </DocSection>
);
