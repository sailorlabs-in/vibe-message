import React from 'react';
import { CodeBlock, NotificationCard } from '@/components/ui';
import {
  Caption,
  DocHeading,
  DocLink,
  DocSection,
  OptionTable,
  Prose,
} from '@/features/docs/components/DocBlocks';

const mono = 'font-mono text-xs';

export const Payload: React.FC = () => (
  <DocSection id="payload">
    <Prose>
      <p>
        The object you pass as <code>notificationData</code>, or fill in with the dashboard’s
        composer. It is stored encrypted and sent to each device as JSON.
      </p>
    </Prose>
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2">
        <NotificationCard
          appName="Acme Tickets"
          title="Doors open at 19:00"
          body="Your seats: Row F, 12 and 13. Show the QR code at gate 3."
          icon="🎟️"
          time="now"
        />
        <Caption>Desktop</Caption>
      </div>
      <div className="space-y-2 rounded-device bg-rail p-3">
        <NotificationCard
          variant="mobile"
          appName="Acme Tickets"
          title="Doors open at 19:00"
          body="Your seats: Row F, 12 and 13. Show the QR code at gate 3."
          icon="🎟️"
          time="now"
        />
        <p className="text-xs text-rail-muted">Phone lock screen</p>
      </div>
    </div>

    <DocHeading id="payload-fields" />
    <OptionTable
      label="Field"
      caption="Notification fields"
      rows={[
        {
          name: 'title',
          type: 'string',
          required: true,
          children: 'Bold first line. Required for every notification that isn’t silent.',
        },
        { name: 'body', type: 'string', children: 'Text under the title.' },
        {
          name: 'icon',
          type: 'string',
          children: (
            <>
              URL of a square image. Without it the service worker uses{' '}
              <code className={mono}>/icon.png</code> from your site.
            </>
          ),
        },
        {
          name: 'image',
          type: 'string',
          children: (
            <>
              URL of a large image, shown by browsers that support it (Chrome and Edge on desktop
              and Android). The API and service worker accept it; the server SDK’s TypeScript type
              doesn’t list it yet.
            </>
          ),
        },
        {
          name: 'click_action',
          type: 'string',
          children: (
            <>
              URL opened when the notification is clicked. Relative paths resolve against your site.
              Default <code className={mono}>/</code>.
            </>
          ),
        },
        {
          name: 'data',
          type: 'object | string',
          children: 'Your own values, passed to your code. See below.',
        },
        {
          name: 'silent',
          type: 'boolean',
          children: (
            <>
              Data-only push. Set for you by <code className={mono}>silentNotification</code>.
            </>
          ),
        },
      ]}
    />

    <DocHeading id="payload-data" />
    <Prose>
      <p>
        <code>data</code> can be an object or a JSON string; the service worker parses strings, so
        your callbacks always get an object. Use it for ids your page needs, not for content the
        reader must see.
      </p>
      <ul>
        <li>
          <code>onMessage</code> and <code>onSilentMessage</code> receive it as{' '}
          <code>payload.data</code> and <code>data</code>.
        </li>
        <li>
          On a click, its keys are merged with <code>click_action</code> and passed to{' '}
          <code>onBackgroundMessage</code>. Don’t use <code>click_action</code> as a key inside{' '}
          <code>data</code>: it would replace the click URL.
        </li>
        <li>
          Push services cap a message at about 4 KB, including the title and body. Send an id and
          fetch the rest.
        </li>
      </ul>
    </Prose>

    <DocHeading id="payload-device" />
    <Prose>
      <p>
        Each device gets your fields plus <code>notificationLogId</code>, which the service worker
        uses to <DocLink to="delivery">report delivery</DocLink>:
      </p>
    </Prose>
    <CodeBlock
      samples={[
        {
          label: 'Visible',
          language: 'json',
          code: `{
  "title": "Doors open at 19:00",
  "body": "Your seats: Row F, 12 and 13. Show the QR code at gate 3.",
  "icon": "https://tickets.example.com/icon-192.png",
  "click_action": "https://tickets.example.com/orders/7731",
  "data": { "orderId": 7731 },
  "notificationLogId": 99231
}`,
        },
        {
          label: 'Silent',
          language: 'json',
          code: `{
  "data": { "type": "REFRESH_CHAT", "chatId": "chat_456" },
  "silent": true,
  "notificationLogId": 99232
}`,
        },
      ]}
    />
  </DocSection>
);
