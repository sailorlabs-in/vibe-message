import React from 'react';
import { Callout, CodeBlock } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  M,
  OptionTable,
  Prose,
} from '@/features/docs/components/DocBlocks';

/** SDK 1.2: the `vibe-message/react` subpath. */
export const ReactBindings: React.FC = () => (
  <DocSection id="react-bindings">
    <Prose>
      <p>
        <code>vibe-message/react</code> wraps the browser client in a provider, hooks and
        components. React 17 or later is an optional peer dependency: the root{' '}
        <code>vibe-message</code> import never loads React.
      </p>
    </Prose>

    <DocHeading id="react-provider" />
    <CodeBlock
      samples={{
        label: 'main.tsx',
        language: 'tsx',
        code: `import { VibeProvider } from 'vibe-message/react';

root.render(
  <VibeProvider
    appId={import.meta.env.VITE_VIBE_APP_ID}
    publicKey={import.meta.env.VITE_VIBE_PUBLIC_KEY}
    serviceWorkerPath="/push-sw.js"
    foregroundToasts
  >
    <App />
  </VibeProvider>
);`,
      }}
    />
    <Prose>
      <p>
        It takes every <DocLink to="client-init">initNotificationClient</DocLink> option, or an
        existing <code>client</code>. The client is created in an effect, so it never exists during
        server rendering; in Next.js put the provider in a <code>&apos;use client&apos;</code>{' '}
        component.
      </p>
    </Prose>

    <DocHeading id="react-hooks" />
    <CodeBlock
      samples={{
        label: 'PushToggle.tsx',
        language: 'tsx',
        code: `import { usePushPermission, usePushSubscription, useNotificationClick } from 'vibe-message/react';

export function PushToggle({ userId }: { userId: string }) {
  const { state } = usePushPermission();
  const { subscribed, subscribe, unsubscribe, loading } = usePushSubscription();
  useNotificationClick(({ url }) => navigate(new URL(url).pathname));

  if (state === 'unsupported') return null;
  return subscribed ? (
    <button disabled={loading} onClick={() => unsubscribe()}>Turn off notifications</button>
  ) : (
    <button disabled={loading} onClick={() => subscribe(userId)}>Turn on notifications</button>
  );
}`,
      }}
    />
    <OptionTable
      label="Hook"
      hideType
      caption="React hooks"
      rows={[
        { name: 'useVibe()', children: '{ client, ready }: client is null until mounted.' },
        { name: 'usePushPermission()', children: '{ state, ready, request }.' },
        {
          name: 'usePushSubscription()',
          children: (
            <>
              {'{ subscribed, externalUserId, subscribe(userId), unsubscribe(), loading, error }'}.
              Uses <M>login</M> and <M>logout</M>.
            </>
          ),
        },
        {
          name: 'useTopics()',
          children: '{ topics, subscribe, unsubscribe, refresh, loading, error }.',
        },
        {
          name: 'useNotificationClick(cb)',
          children: 'Runs cb on every click while the component is mounted.',
        },
        {
          name: 'useForegroundMessage(cb)',
          children: 'Runs cb for pushes that arrive while the page is visible.',
        },
      ]}
    />

    <DocHeading id="react-components" />
    <CodeBlock
      samples={{
        label: 'Settings.tsx',
        language: 'tsx',
        code: `import { VibeInbox, VibePreferenceCenter, VibeSoftAsk } from 'vibe-message/react';

<VibeSoftAsk when={!!user} externalUserId={user?.id} onResult={(r) => track('soft_ask', r)} />
<VibePreferenceCenter
  categories={[
    { topic: 'offers', label: 'Offers' },
    { topic: 'tips', label: 'Tips' },
  ]}
/>
<VibeInbox userHash={me.vibeUserHash} />`,
      }}
    />
    <Prose>
      <p>
        Each component takes the options of its <DocLink to="widgets">widget</DocLink> plus{' '}
        <code>className</code>, <code>style</code> and <code>id</code>.{' '}
        <code>&lt;VibeInbox&gt;</code> needs the <DocLink to="inbox-hash">user hash</DocLink> from
        your server.
      </p>
    </Prose>
  </DocSection>
);

/** SDK 1.2: `npx vibe-message` commands. */
export const Cli: React.FC = () => (
  <DocSection id="cli">
    <Prose>
      <p>
        The package ships a small CLI. Run <code>npx vibe-message --help</code> for every flag.
      </p>
    </Prose>

    <DocHeading id="cli-init" />
    <CodeBlock
      samples={{
        label: 'init',
        language: 'bash',
        code: `npx vibe-message init                 # writes public/push-sw.js (auto-detects public/, out/, dist/, static/)
npx vibe-message init --dir static    # choose the folder
npx vibe-message init --force         # overwrite a push-sw.js you changed`,
      }}
    />

    <DocHeading id="cli-test" />
    <CodeBlock
      samples={{
        label: 'test',
        language: 'bash',
        code: `export VIBE_APP_ID=app_xxx VIBE_SECRET_KEY=sk_xxx
npx vibe-message test --user user_123 --title "Hello" --body "From the CLI" --url /inbox`,
      }}
    />
    <Prose>
      <p>
        Sends one push through <code>POST /push/send</code>. <code>--app-id</code>,{' '}
        <code>--secret-key</code> and <code>--base-url</code> override <code>VIBE_APP_ID</code>,{' '}
        <code>VIBE_SECRET_KEY</code> and <code>VIBE_BASE_URL</code>. Keep the secret key out of your
        shell history on shared machines.
      </p>
    </Prose>

    <DocHeading id="cli-doctor" />
    <CodeBlock samples={{ label: 'doctor', language: 'bash', code: 'npx vibe-message doctor' }} />
    <Prose>
      <p>
        Checks that <code>push-sw.js</code> exists and is the current version (its first line is{' '}
        <code>// vibe-message-sw v1.2.0</code>), that the gateway answers{' '}
        <code>GET /sdk/vapid-public-key</code>, and reminds you that push needs HTTPS or{' '}
        <code>localhost</code>.
      </p>
    </Prose>
  </DocSection>
);

/** SDK 1.2: upgrade notes. */
export const Upgrading: React.FC = () => (
  <DocSection id="upgrading">
    <DocHeading id="upgrade-steps" />
    <CodeBlock
      samples={{
        label: 'Upgrade',
        language: 'bash',
        code: `npm install vibe-message@latest
npx vibe-message init --force   # the 1.2 service worker
npx vibe-message doctor`,
      }}
    />
    <Prose>
      <p>
        The new service worker brings click and dismiss tracking, action buttons and the other rich
        fields, and subscription refresh. Re-apply any edits you made to the old file.
      </p>
    </Prose>

    <DocHeading id="upgrade-compat" />
    <Prose>
      <ul>
        <li>
          Every 1.1 call works unchanged: <code>registerDevice</code>, <code>unregisterDevice</code>
          , <code>onMessage</code>, <code>onBackgroundMessage</code>, <code>onSilentMessage</code>,{' '}
          <code>notification</code> and <code>silentNotification</code> with{' '}
          <code>externalUsers</code> and <code>scheduledAt</code>.
        </li>
        <li>
          The gateway still accepts older SDKs and older service workers; they just don’t get the
          new features.
        </li>
        <li>
          Server methods now resolve with a typed result and reject with an <code>Error</code> that
          has <code>code</code> (the API’s <code>errorCode</code>) and <code>status</code>.
        </li>
      </ul>
    </Prose>
    <Callout title="Keep the old worker for a while?">
      That works: pushes still arrive. Clicks are then not tracked, buttons are not shown and a
      rotated subscription is only repaired the next time the page calls <M>syncSubscription</M> (on
      start by default).
    </Callout>
  </DocSection>
);
