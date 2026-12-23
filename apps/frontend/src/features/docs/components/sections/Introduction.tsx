import React from 'react';
import { Link } from 'react-router-dom';
import { Callout, NotificationCard } from '@/components/ui';
import {
  Caption,
  DocHeading,
  DocLink,
  DocSection,
  OptionTable,
  Prose,
} from '@/features/docs/components/DocBlocks';

const FLOW = [
  {
    title: 'Your site registers the browser',
    body: 'The client SDK asks for permission, subscribes through the browser’s Push API and registers the subscription as a device for one of your user ids.',
  },
  {
    title: 'Your server sends a notification',
    body: 'The server SDK posts the notification, encrypted with your secret key. Vibe Message stores it and queues delivery.',
  },
  {
    title: 'The browser shows it',
    body: 'A worker delivers it through the browser’s push service. The service worker on your site shows it, or hands it to your open tab, and reports back.',
  },
];

export const Introduction: React.FC = () => (
  <DocSection id="introduction">
    <Prose>
      <p>
        Vibe Message is a web push service. You create an app in the dashboard, add the{' '}
        <code>vibe-message</code> package to your site, register each browser as a device for your
        own user id, and send notifications from your backend. It is built on the Web Push standard
        (VAPID), so there is no vendor SDK inside the browser beyond a small client and one service
        worker file.
      </p>
      <p>
        Use it on the hosted service at <code>vibemessage.sailorlabs.in</code>, or run the whole
        stack on your own servers with Docker (<DocLink to="self-hosting">self-hosting</DocLink>).
      </p>
    </Prose>

    <DocHeading id="how-it-works" />
    <ol className="space-y-4">
      {FLOW.map((step, i) => (
        <li key={step.title} className="flex gap-4">
          <span
            aria-hidden
            className="tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line-strong text-xs font-bold text-ink"
          >
            {i + 1}
          </span>
          <div>
            <p className="font-semibold text-ink">{step.title}</p>
            <p className="mt-0.5 text-sm text-ink-soft">{step.body}</p>
          </div>
        </li>
      ))}
    </ol>
    <div className="max-w-sm space-y-2">
      <NotificationCard
        appName="Your app"
        title="Your order has shipped"
        body="It should arrive on Thursday. Tap to track it."
        icon="📦"
        time="now"
      />
      <Caption>
        What the reader sees when your tab is in the background or closed. When your tab is open and
        visible, the message goes to your code instead (see{' '}
        <DocLink to="client-messages">listen for messages</DocLink>).
      </Caption>
    </div>

    <DocHeading id="credentials" />
    <Prose>
      <p>
        Every app you create in the dashboard gets three values. Find them on the app’s overview
        tab.
      </p>
    </Prose>
    <OptionTable
      label="Credential"
      plainNames
      hideType
      caption="App credentials"
      rows={[
        {
          name: 'App ID',
          children: (
            <>
              Public identifier, starts with <code className="font-mono text-xs">app_</code>. Used
              by both SDKs.
            </>
          ),
        },
        {
          name: 'Public key',
          children:
            'Used by the client SDK in the browser. It encrypts device registrations, so it is safe to ship in your frontend bundle.',
        },
        {
          name: 'Secret key',
          children:
            'Used by the server SDK only. Anyone holding it can send notifications to your users. You can rotate it from the app page; the old key stops working at once.',
        },
      ]}
    />
    <Callout tone="bad" title="Keep the secret key on your server">
      Never put the secret key in frontend code, a mobile app or a public repository. If it leaks,
      rotate it from the app page and update your backend.
    </Callout>

    <DocHeading id="hosted-tier" />
    <Prose>
      <p>
        The hosted service is free and runs on a single shared node. It is meant for students,
        personal projects, prototypes and small applications. New accounts are reviewed by an
        administrator before they can create apps, and each account has an app limit and a cron job
        limit (see <DocLink to="limits">limits and retention</DocLink>).
      </p>
      <p>
        Large or commercial workloads are not a fit for the shared tier. Run your own install
        instead: request an enterprise licence key from the Enterprise tab of your{' '}
        <Link to="/profile">profile</Link> and follow the{' '}
        <DocLink to="self-hosting">self-hosting guide</DocLink>. A self-hosted install has no app or
        cron job limits.
      </p>
    </Prose>
  </DocSection>
);
