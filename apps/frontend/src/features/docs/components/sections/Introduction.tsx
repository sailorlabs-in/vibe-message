import React from 'react';
import { Link } from 'react-router-dom';
import { Callout, NotificationCard } from '@/components/ui';
import {
  Caption,
  DocHeading,
  DocLink,
  DocSection,
  M,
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
    body: 'The server SDK posts the notification, encrypted with your secret key. The API stores it and queues delivery, then answers at once.',
  },
  {
    title: 'A worker delivers it',
    body: 'A background worker sends it to each matching device through the browser vendor’s push service (Google, Mozilla, Apple or Microsoft).',
  },
  {
    title: 'The browser shows it and reports back',
    body: 'The service worker on your site shows the notification, or hands it to your open tab, and reports delivery so your history shows what happened.',
  },
];

export const Introduction: React.FC = () => (
  <DocSection id="introduction">
    <Prose>
      <p>
        Vibe Message is a web push service. You create an app in the dashboard, add the{' '}
        <code>vibe-message</code> npm package to your site, register each browser as a device for
        your own user id, and send notifications from your backend. It is built on the Web Push
        standard (RFC 8030, RFC 8291 and VAPID), so the browser side is a small client plus one
        service worker file that lives in your project.
      </p>
      <p>
        Use the hosted service at <code>vibemessage.sailorlabs.in</code>, or run the whole stack on
        your own servers with Docker (<DocLink to="self-hosting">self-hosting</DocLink>). The same
        SDK works with both.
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
        What the reader sees when your site is in the background or closed. When a tab of your site
        is open and visible, the message goes to your code instead (see{' '}
        <DocLink to="client-messages">message callbacks</DocLink>).
      </Caption>
    </div>

    <DocHeading id="concepts" />
    <OptionTable
      label="Term"
      plainNames
      hideType
      caption="Key concepts"
      rows={[
        {
          name: 'App',
          children:
            'One project or website. It has its own credentials, devices, history, drip campaign and members. You can switch an app off without deleting it.',
        },
        {
          name: 'External user id',
          children: (
            <>
              Your own identifier for a person (database id, email, anything stable), passed as a
              string. You target notifications with it; Vibe Message never needs your user data.
            </>
          ),
        },
        {
          name: 'Device',
          children: (
            <>
              One browser’s push subscription registered for one external user id in one app. A
              person signed in on a laptop and a phone has two devices. Each device stores the
              browser’s time zone and is either active or inactive.
            </>
          ),
        },
        {
          name: 'Notification',
          children:
            'One send: visible or silent, immediate or scheduled, to everyone or to a list of user ids. It is kept in the app’s history until retention removes it.',
        },
        {
          name: 'Delivery log',
          children: (
            <>
              One line per device per notification, with a status (<M>PENDING</M>, <M>SENT</M>,{' '}
              <M>DELIVERED</M> or <M>FAILED</M>) and an error message when it failed.
            </>
          ),
        },
      ]}
    />

    <DocHeading id="credentials" />
    <Prose>
      <p>Every app gets three values when you create it. Find them on the app’s overview tab.</p>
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
              Public identifier: <M>app_</M> followed by 16 letters and digits. Used by both SDKs
              and sent in clear in every request.
            </>
          ),
        },
        {
          name: 'Public key',
          children: (
            <>
              Used by the client SDK. It encrypts device registrations, and it is safe to ship in
              your frontend bundle. It cannot send notifications. Despite its name it starts with{' '}
              <M>sk_</M>, like the secret key.
            </>
          ),
        },
        {
          name: 'Secret key',
          children: (
            <>
              <M>sk_</M> followed by 64 characters. Used by the server SDK only: whoever holds it
              can send notifications to all your users. The owner can rotate it at any time.
            </>
          ),
        },
      ]}
    />
    <Callout tone="bad" title="Keep the secret key on your server">
      Never put the secret key in frontend code, a mobile app or a public repository. Because the
      public and secret keys look alike, check which one you copied. If the secret leaks,{' '}
      <DocLink to="dash-keys">rotate it</DocLink> and update your backend.
    </Callout>

    <DocHeading id="hosted-tier" />
    <Prose>
      <p>
        The hosted service is free and runs on a single shared node. It is meant for students,
        personal projects, prototypes and small applications. New accounts start as pending:
        confirming your email address approves the account, or an administrator approves it. An
        approved account can create 5 apps and 10 cron jobs unless an administrator raises the
        limits (see <DocLink to="dash-accounts">accounts and approval</DocLink>).
      </p>
      <p>
        Large or commercial workloads are not a fit for the shared tier. Run your own install
        instead: request an enterprise licence key from the Enterprise tab of your{' '}
        <Link to="/profile">profile</Link> and follow the{' '}
        <DocLink to="self-hosting">self-hosting guide</DocLink>. A self-hosted install approves
        sign-ups automatically and has no app or cron job limits.
      </p>
    </Prose>
  </DocSection>
);
