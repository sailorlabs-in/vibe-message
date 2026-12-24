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
          name: 'isSupported',
          type: 'function',
          children: (
            <>
              Whether this browser can receive web push (1.2). See{' '}
              <DocLink to="sub-support">support and permission</DocLink>.
            </>
          ),
        },
        {
          name: 'getInstallState',
          type: 'function',
          children: (
            <>
              iOS Home Screen detection (1.2). See <DocLink to="ui-ios">iOS install guide</DocLink>.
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
          name: 'vibe-message/react',
          type: 'subpath',
          children: (
            <>
              Provider, hooks and components (1.2). See{' '}
              <DocLink to="react-bindings">React bindings</DocLink>.
            </>
          ),
        },
        {
          name: 'vibe-message init | test | doctor',
          type: 'CLI',
          children: (
            <>
              Writes <M>push-sw.js</M>, sends a test push, checks your setup. See{' '}
              <DocLink to="cli">CLI</DocLink>.
            </>
          ),
        },
      ]}
    />
    <Prose>
      <p>
        Since 1.2 every public type is exported too, including <code>NotificationPayload</code>,{' '}
        <code>NotificationClickEvent</code>, <code>SendOptions</code>, <code>SendResult</code>,{' '}
        <code>NotificationStatus</code> and <code>InboxItem</code>.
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
        { name: 'dist/react/*', children: 'The vibe-message/react subpath (1.2).' },
        { name: 'bin/vibe-message.js', children: 'The CLI (init, test, doctor).' },
        { name: 'bin/sw-template.js', children: 'The service worker template.' },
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
        The SDK talks to public routes (<DocLink to="rest-api">REST API</DocLink>) whose paths and
        bodies never change, so older SDK versions keep working against newer servers, and one SDK
        version works with both the hosted service and self-hosted installs. Check the npm page for
        the latest version.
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
      <M>npx vibe-message init --force</M> again and re-apply any changes you made to it. See{' '}
      <DocLink to="upgrading">upgrading from 1.1</DocLink>.
    </Callout>
  </DocSection>
);
