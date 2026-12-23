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

export const SdkPackage: React.FC = () => (
  <DocSection id="sdk-package">
    <Prose>
      <p>
        <code>vibe-message</code> on npm is one package with two clients: a browser client that
        registers devices and receives messages, and a server client that sends notifications. It
        also ships a small CLI that writes the service worker. Its only runtime dependency is{' '}
        <code>crypto-js</code>.
      </p>
    </Prose>

    <DocHeading id="sdk-exports" />
    <OptionTable
      label="Export"
      caption="Package exports"
      rows={[
        {
          name: 'initNotificationClient',
          type: 'function',
          children: (
            <>
              Creates a browser client. See <DocLink to="client-init">client SDK</DocLink>.
            </>
          ),
        },
        {
          name: 'NotificationClient',
          type: 'class',
          children: (
            <>
              The browser client. <M>initNotificationClient(o)</M> is the same as{' '}
              <M>new NotificationClient(o)</M>.
            </>
          ),
        },
        {
          name: 'initServerClient',
          type: 'function',
          children: (
            <>
              Creates a server client. See <DocLink to="server-init">server SDK</DocLink>.
            </>
          ),
        },
        {
          name: 'NotificationServerClient',
          type: 'class',
          children: 'The server client, also constructible with new.',
        },
        {
          name: 'InitOptions',
          type: 'type',
          children: 'Options of initNotificationClient.',
        },
        {
          name: 'RegisterDeviceOptions',
          type: 'type',
          children: 'Options of registerDevice.',
        },
        {
          name: 'ServerInitOptions',
          type: 'type',
          children: 'Options of initServerClient.',
        },
        {
          name: 'NotificationData',
          type: 'type',
          children: 'The notificationData object of server.notification().',
        },
        {
          name: 'PushSubscription',
          type: 'type',
          children: 'The subscription shape sent to the API: endpoint plus p256dh and auth keys.',
        },
        {
          name: 'vibe-message init',
          type: 'CLI',
          children: (
            <>
              Writes <M>push-sw.js</M>. See <DocLink to="sw-generate">generate the file</DocLink>.
            </>
          ),
        },
      ]}
    />
    <Prose>
      <p>
        The callback payload types are not exported. TypeScript infers them inside{' '}
        <code>onMessage</code> and friends; if you need a named type, use{' '}
        <code>{'Parameters<Parameters<NotificationClient["onMessage"]>[0]>[0]'}</code>.
      </p>
    </Prose>

    <DocHeading id="sdk-runtime" />
    <OptionTable
      label="File"
      hideType
      caption="Build outputs"
      rows={[
        { name: 'dist/index.js', children: 'CommonJS build (main). Used by require().' },
        { name: 'dist/index.esm.js', children: 'ES module build (module). Used by bundlers.' },
        { name: 'dist/index.d.ts', children: 'TypeScript declarations.' },
        { name: 'bin/vibe-message.js', children: 'The init CLI.' },
      ]}
    />
    <Prose>
      <ul>
        <li>
          <strong>Browser client:</strong> needs <code>navigator.serviceWorker</code>,{' '}
          <code>PushManager</code> and <code>Notification</code>, and a secure context (HTTPS or{' '}
          <code>localhost</code>). Importing the package on the server is fine, but create the
          client only in the browser: its constructor reads <code>navigator</code>.
        </li>
        <li>
          <strong>Server client:</strong> uses the global <code>fetch</code>, so it needs Node.js 18
          or later, or another runtime with <code>fetch</code> (Bun, Deno, edge runtimes).
        </li>
      </ul>
    </Prose>

    <DocHeading id="sdk-versions" />
    <Prose>
      <p>
        The SDK talks to five public routes (<DocLink to="rest-api">REST API</DocLink>) whose paths
        and bodies never change, so older SDK versions keep working against newer servers, and one
        SDK version works with both the hosted service and self-hosted installs. Check the npm page
        for the latest version.
      </p>
    </Prose>
    <CodeBlock
      samples={[
        { label: 'npm', language: 'bash', code: 'npm install vibe-message@latest' },
        { label: 'Check version', language: 'bash', code: 'npm ls vibe-message' },
      ]}
    />
    <Callout title="Regenerate the service worker after upgrading">
      The service worker template ships inside the package. After an upgrade, run{' '}
      <M>npx vibe-message init</M> again (it overwrites <M>push-sw.js</M>) and re-apply any changes
      you made to it.
    </Callout>
  </DocSection>
);
