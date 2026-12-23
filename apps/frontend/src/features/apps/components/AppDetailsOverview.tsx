import React, { useRef } from 'react';
import { useSystem } from '@/context/SystemContext';
import type { AppWithStats } from '@/types';
import {
  Callout,
  CodeBlock,
  CopyField,
  CountUp,
  Panel,
  PanelBody,
  PanelHeader,
  type CodeSample,
} from '@/components/ui';
import { gsap, useGSAP, DUR, motion } from '@/lib/gsap';
import { type AppPermissions, formatDate } from './AppDetailsShared';
import { AppDetailsSettings } from './AppDetailsSettings';
import { AppDetailsDangerZone } from './AppDetailsDangerZone';

function buildSamples(app: AppWithStats, baseUrl: string | null): CodeSample[] {
  const base = baseUrl ? `\n  baseUrl: '${baseUrl}',` : '';
  return [
    {
      label: 'Install',
      language: 'bash',
      code: `npm install vibe-message

# Creates the service worker that shows notifications in the browser
npx vibe-message init`,
    },
    {
      label: 'Browser',
      language: 'ts',
      code: `import { initNotificationClient } from 'vibe-message';

const client = initNotificationClient({
  appId: '${app.public_app_id}',
  publicKey: '${app.public_key}',${base}
});

// Runs when a notification arrives while the page is open
client.onMessage((payload) => {
  console.log('Received payload:', payload);
});

// Asks for permission and registers this browser for your user
await client.registerDevice({
  externalUserId: 'user-123',
});`,
    },
    {
      label: 'Server',
      language: 'ts',
      code: `import { initServerClient } from 'vibe-message';

// Server only: the secret key must never reach a browser
const vibe = initServerClient({
  appId: '${app.public_app_id}',
  secretKey: '${app.secret_key}',${base}
});

const result = await vibe.notification({
  notificationData: {
    title: 'Hello!',
    body: 'This is a push notification',
    icon: 'https://yoursite.com/icon.png',
    data: { key: 'value' }, // optional custom data
  },
  externalUsers: ['user-123'], // omit to send to every device
});`,
    },
  ];
}

const Stat: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="bg-surface px-5 py-4">
    <p className="text-sm text-ink-muted">{label}</p>
    <div className="mt-1 text-xl font-extrabold text-ink">{children}</div>
  </div>
);

export const AppDetailsOverview: React.FC<{
  app: AppWithStats;
  perms: AppPermissions;
  globalRetention: number | null;
}> = ({ app, perms, globalRetention }) => {
  const { isSelfHosted } = useSystem();
  const root = useRef<HTMLDivElement>(null);
  const secretRef = useRef<HTMLDivElement>(null);
  const { contextSafe } = useGSAP({ scope: root });

  // A new secret replaces the old one in place; a short fade-in shows the value changed.
  const acknowledgeRotation = contextSafe(() => {
    if (!secretRef.current || motion.reduced()) {
      return;
    }
    gsap.fromTo(
      secretRef.current,
      { opacity: 0.25, y: 4 },
      { opacity: 1, y: 0, duration: DUR.enter, ease: 'power3.out' }
    );
  });

  const baseUrl = isSelfHosted ? `${window.location.origin}/api` : null;
  const retention =
    app.retention_days === null
      ? globalRetention === null
        ? 'Platform default'
        : `${globalRetention} days`
      : `${app.retention_days} ${app.retention_days === 1 ? 'day' : 'days'}`;

  return (
    <div ref={root} className="space-y-6">
      {perms.isInternal && (
        <Callout title="Built-in app">
          This app delivers dashboard alerts to your own users. Its name, keys and status are
          managed by the platform, so it cannot be edited, rotated or deleted.
        </Callout>
      )}
      {!perms.isInternal && perms.isViewer && (
        <Callout title="You have view-only access">
          You can read keys, devices and history. Ask the owner to make you a moderator to edit the
          app or send notifications.
        </Callout>
      )}

      <Panel className="overflow-hidden">
        <div className="grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
          <Stat label="Devices">
            <CountUp value={app.device_count} />
          </Stat>
          <Stat label="Notifications">
            <CountUp value={app.notification_count} />
          </Stat>
          <Stat label="Kept for">
            <span className="tabular">{retention}</span>
          </Stat>
          <Stat label="Created">
            <span className="tabular">{formatDate(app.created_at)}</span>
          </Stat>
        </div>
      </Panel>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <Panel>
            <PanelHeader
              title="Credentials"
              description="The app id and public key go in browser code. The secret key stays on your server."
            />
            <PanelBody className="space-y-5">
              <CopyField
                label="App ID"
                value={app.public_app_id}
                hint="Identifies this app in both SDKs."
              />
              <CopyField
                label="Public key"
                value={app.public_key}
                hint="Safe in client-side code. The browser SDK uses it to register devices."
              />
              <div ref={secretRef}>
                <CopyField
                  label="Secret key"
                  value={app.secret_key}
                  secret
                  hint={
                    <span className="text-bad">
                      Server only. Anyone with this key can send notifications to your users.
                    </span>
                  }
                />
              </div>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader
              title="Integration"
              description="Snippets already filled in with this app's keys. Install first, then add the browser and server code."
            />
            <PanelBody>
              <CodeBlock samples={buildSamples(app, baseUrl)} />
            </PanelBody>
          </Panel>
        </div>

        <AppDetailsSettings app={app} perms={perms} globalRetention={globalRetention} />
      </div>

      <AppDetailsDangerZone app={app} perms={perms} onSecretRotated={acknowledgeRotation} />
    </div>
  );
};
