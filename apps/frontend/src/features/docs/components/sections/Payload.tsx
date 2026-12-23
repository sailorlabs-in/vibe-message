import React from 'react';
import { CodeBlock, NotificationCard } from '@/components/ui';
import {
  Caption,
  DocHeading,
  DocLink,
  DocSection,
  M,
  OptionTable,
  Prose,
  SimpleTable,
} from '@/features/docs/components/DocBlocks';

export const Payload: React.FC = () => (
  <DocSection id="payload">
    <Prose>
      <p>
        The notification object: <code>notificationData</code> in the server SDK,{' '}
        <code>notification</code> in the REST API, or the composer form in the dashboard. It is
        stored encrypted and sent to each device as JSON, unchanged apart from one added field.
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
          children: (
            <>
              Bold first line. Required unless <M>silent</M> is true (
              <M>notification.title is required</M>). Operating systems cut long titles; keep it
              under about 50 characters.
            </>
          ),
        },
        {
          name: 'body',
          type: 'string',
          children:
            'Text under the title. Shown on two to four lines depending on the platform; about 120 characters is safe.',
        },
        {
          name: 'icon',
          type: 'string',
          children: (
            <>
              Absolute or site-relative URL of a square image (192×192 px works everywhere). Without
              it the service worker uses <M>/icon.png</M> from your site.
            </>
          ),
        },
        {
          name: 'image',
          type: 'string',
          children: (
            <>
              URL of a large image (about 2:1). The API and service worker pass it through, but the
              server SDK’s <M>NotificationData</M> type doesn’t declare it and the dashboard
              composer has no field for it. In TypeScript, build the object first and pass the
              variable, or send it with the REST API.
            </>
          ),
        },
        {
          name: 'click_action',
          type: 'string',
          children: (
            <>
              URL opened on click. Relative paths resolve against your site’s origin. Default{' '}
              <M>/</M>.
            </>
          ),
        },
        {
          name: 'data',
          type: 'object | string',
          children: (
            <>
              Your values for your code. See <DocLink to="payload-data">custom data</DocLink>.
            </>
          ),
        },
        {
          name: 'silent',
          type: 'boolean',
          children: (
            <>
              Data-only push: nothing is shown and <M>title</M> isn’t required. Set for you by{' '}
              <M>silentNotification</M>.
            </>
          ),
        },
      ]}
    />
    <Prose>
      <p>
        The API checks only <code>title</code> (and that <code>notification</code> is an object).
        Other keys are stored and delivered as they are, so the service worker sees anything you
        add, for example a <code>tag</code> you want to read in a customised worker.
      </p>
    </Prose>

    <DocHeading id="payload-rendering" />
    <SimpleTable
      caption="Rendering by platform"
      headers={['Platform', 'Shows', 'Ignores']}
      rows={[
        ['Chrome and Edge, Windows', 'Title, body, icon, image, site name', 'Badge'],
        [
          'Chrome and Edge, macOS',
          'Title, body, icon, site name (in macOS notification style)',
          'Image, badge',
        ],
        [
          'Chrome, Android',
          'Title, body, icon, image when expanded, badge in the status bar',
          'None',
        ],
        ['Firefox, desktop', 'Title, body, icon, site name', 'Image, badge'],
        ['Safari, macOS 13+', 'Title, body, with the site’s own icon', 'Icon, image, badge'],
        [
          'iOS and iPadOS 16.4+ (Home Screen apps)',
          'Title, body, with the installed app’s icon',
          'Icon, image, badge',
        ],
      ]}
    />
    <Prose>
      <p>
        Every platform shows title and body, so put everything the reader needs there. Treat icon
        and image as extras; browsers change their rendering between versions. Do-not-disturb and
        focus modes can hide notifications on all platforms while still counting them as delivered.
      </p>
    </Prose>

    <DocHeading id="payload-data" />
    <Prose>
      <p>
        <code>data</code> can be an object or a JSON string. The service worker parses strings, so
        your code always gets an object; a string that isn’t JSON is passed as is.
      </p>
      <ul>
        <li>
          <code>onMessage</code> receives it as <code>payload.data</code>, and{' '}
          <code>onSilentMessage</code> receives it directly.
        </li>
        <li>
          For system notifications it is stored on the notification as{' '}
          <code>{'{ click_action, ...data }'}</code> (a non-object value becomes{' '}
          <code>{'{ click_action, data: value }'}</code>) and passed to{' '}
          <code>onBackgroundMessage</code> on click. A <code>click_action</code> key inside{' '}
          <code>data</code> overrides the real one.
        </li>
        <li>
          Send ids, not content. Data is encrypted in transit and at rest, but it does reach the
          browser, where your page and extensions can read it.
        </li>
      </ul>
    </Prose>

    <DocHeading id="payload-limits" />
    <SimpleTable
      caption="Payload limits"
      headers={['Limit', 'Value', 'What happens past it']}
      rows={[
        [
          'Push message',
          'About 4 KB of JSON per device, including notificationLogId',
          <>
            The push service refuses it (HTTP 413) and the device’s log line becomes <M>FAILED</M>{' '}
            with <M>PERMANENT_ERROR</M>.
          </>,
        ],
        [
          'API request body',
          'About 100 KB',
          <>
            <M>413</M> with <M>common.payload-too-large</M>. Mostly relevant for very long{' '}
            <M>externalUsers</M> lists.
          </>,
        ],
      ]}
    />

    <DocHeading id="payload-device" />
    <Prose>
      <p>
        The worker decrypts the stored payload and, for each device, adds{' '}
        <code>notificationLogId</code>: the id of that device’s log line. The service worker sends
        it back to <DocLink to="api-track">/sdk/track</DocLink> so the line can turn{' '}
        <em>Delivered</em>.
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
