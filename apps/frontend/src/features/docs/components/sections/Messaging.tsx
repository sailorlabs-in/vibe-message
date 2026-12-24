import React from 'react';
import { Callout, CodeBlock, NotificationCard } from '@/components/ui';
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

/** A notification card with its action buttons, the way Chrome on desktop shows them. */
const CardWithActions: React.FC<{ actions: string[] }> = ({ actions }) => (
  <div>
    <NotificationCard
      className="!rounded-b-none"
      appName="example.com"
      title="Priya commented on your post"
      body={'"This is exactly what I needed, thanks!"'}
      icon="💬"
      time="now"
    />
    <div className="-mt-px grid grid-cols-2 divide-x divide-line rounded-b-[12px] border border-line bg-surface shadow-notif">
      {actions.map((a) => (
        <span key={a} className="px-3 py-2 text-center text-xs font-semibold text-primary">
          {a}
        </span>
      ))}
    </div>
  </div>
);

/** SDK 1.2: action buttons and the other rich notification fields. */
export const RichNotifications: React.FC = () => (
  <DocSection id="rich">
    <Prose>
      <p>
        <code>notificationData</code> (and <code>notification</code> in the REST API and the
        dashboard composer) accepts the rich fields of the browser Notification API. The 1.2 service
        worker shows them; browsers decide which ones they display (Safari shows no buttons or
        images, for example).
      </p>
    </Prose>

    <DocHeading id="rich-actions" />
    <CodeBlock
      samples={{
        label: 'actions.ts',
        language: 'ts',
        code: `await vibe.notification({
  notificationData: {
    title: 'Priya commented on your post',
    body: '"This is exactly what I needed, thanks!"',
    click_action: '/posts/381',
    actions: [
      { action: 'reply', title: 'Reply', url: '/posts/381#reply' },
      { action: 'like', title: 'Like' },
    ],
  },
  externalUsers: ['user_123'],
});`,
      }}
    />
    <div className="max-w-sm space-y-2">
      <CardWithActions actions={['Reply', 'Like']} />
      <Caption>
        Up to two buttons. A button without a url opens click_action; the click reaches
        onNotificationClick with its action id.
      </Caption>
    </div>
    <Prose>
      <p>
        Action ids are 1 to 64 characters of letters, digits and <code>_ . : -</code>. The click,
        and which button, is recorded on the delivery log (see{' '}
        <DocLink to="sub-clicks">click handling</DocLink>).
      </p>
    </Prose>

    <DocHeading id="rich-fields" />
    <OptionTable
      label="Field"
      caption="Rich notification fields"
      rows={[
        { name: 'image', type: 'string', children: 'Large image URL (about 2:1).' },
        {
          name: 'badge',
          type: 'string',
          children: 'Small monochrome icon for the Android status bar (96×96 px).',
        },
        {
          name: 'tag',
          type: 'string',
          children:
            'A newer notification with the same tag replaces the older one on screen. Without it, the service worker’s default applies.',
        },
        {
          name: 'renotify',
          type: 'boolean',
          children: 'With a tag: alert again (sound, vibration) when replacing.',
        },
        {
          name: 'requireInteraction',
          type: 'boolean',
          children: 'Keep it on screen until the reader acts (desktop browsers).',
        },
        { name: 'vibrate', type: 'number[]', children: 'Vibration pattern in ms, up to 10 items.' },
        { name: 'timestamp', type: 'number', children: 'Time shown on the notification (ms).' },
        { name: 'lang', type: 'string', children: 'Language tag, e.g. en or hi-IN.' },
        { name: 'dir', type: "'auto' | 'ltr' | 'rtl'", children: 'Text direction.' },
      ]}
    />
  </DocSection>
);

/** SDK 1.2: delivery options, idempotency, batch, status, cancel, quiet hours, frequency cap. */
export const DeliveryOptions: React.FC = () => (
  <DocSection id="delivery-options">
    <Prose>
      <p>
        Options that control how and whether a push is delivered, and server methods to follow it up
        afterwards. Every option works on <code>notification</code>, <code>silentNotification</code>{' '}
        and each <code>sendEach</code> message.
      </p>
    </Prose>

    <DocHeading id="opt-headers" />
    <CodeBlock
      samples={{
        label: 'options.ts',
        language: 'ts',
        code: `await vibe.notification({
  notificationData: { title: 'Your driver is 2 minutes away' },
  externalUsers: ['user_123'],
  ttl: 300,                  // drop it if the device is offline for 5 minutes
  urgency: 'high',           // 'very-low' | 'low' | 'normal' | 'high'
  collapseKey: 'driver-eta', // a newer undelivered push with this key replaces this one
});`,
      }}
    />
    <SimpleTable
      caption="Delivery options"
      headers={['Option', 'What it does']}
      codeColumn={0}
      rows={[
        [
          'ttl',
          'Seconds the push service keeps the message for an offline device, up to 2419200 (28 days, the default).',
        ],
        [
          'urgency',
          <>
            Hint for battery-saving devices. <M>high</M> also bypasses the app’s quiet hours and
            frequency cap.
          </>,
        ],
        [
          'collapseKey',
          '1 to 32 characters of letters, digits, _ and -. Only the newest waiting message with the key is delivered.',
        ],
      ]}
    />

    <DocHeading id="opt-idempotency" />
    <CodeBlock
      samples={{
        label: 'idempotency.ts',
        language: 'ts',
        code: `await vibe.notification({
  notificationData: { title: 'Payment received' },
  externalUsers: ['user_123'],
  idempotencyKey: \`payment-\${payment.id}\`,
});`,
      }}
    />
    <Prose>
      <p>
        The same key within 24 hours returns the first result instead of sending again, so you can
        retry after a timeout safely. Keys are up to 255 characters and scoped to the app.
      </p>
    </Prose>

    <DocHeading id="opt-batch" />
    <CodeBlock
      samples={{
        label: 'batch.ts',
        language: 'ts',
        code: `const results = await vibe.sendEach([
  { notificationData: { title: 'Hi Asha' }, externalUsers: ['asha'] },
  { notificationData: { title: 'Hi Ben' }, externalUsers: ['ben'], urgency: 'low' },
  { silentData: { type: 'REFRESH' }, topics: ['dashboard'] },
]);
// [{ index: 0, success: true, notificationId: 51 },
//  { index: 1, success: false, errorCode: 'common.validation-error', message: '...' }, ...]`,
      }}
    />
    <Prose>
      <p>
        Up to 100 messages per call (more rejects with <code>push.batch-too-large</code>). One bad
        message does not fail the others, so check <code>success</code> on each result.
      </p>
    </Prose>

    <DocHeading id="opt-status" />
    <CodeBlock
      samples={{
        label: 'status.ts',
        language: 'ts',
        code: `const status = await vibe.getNotification(51, { includeLogs: true });
// { status: 'scheduled' | 'pending' | 'dispatched' | 'cancelled',
//   scheduledAt, dispatchedAt, cancelledAt, stats, logs }

const stats = await vibe.getDeliveryStats(51);
// { total, pending, sent, delivered, failed, skipped, clicked, dismissed }`,
      }}
    />

    <DocHeading id="opt-cancel" />
    <CodeBlock
      samples={{
        label: 'cancel.ts',
        language: 'ts',
        code: `const { notificationId } = await vibe.notification({
  notificationData: { title: 'Your trial ends tomorrow' },
  externalUsers: ['user_123'],
  scheduledAt: trialEnd,
});

// The user upgraded in the meantime:
await vibe.cancelScheduled(notificationId);`,
      }}
    />
    <Prose>
      <p>
        Only scheduled notifications that have not been sent can be cancelled; anything else rejects
        with <code>notification.not-cancellable</code>. Owners and moderators can also cancel from
        the app’s Scheduled tab.
      </p>
    </Prose>

    <DocHeading id="opt-quiet" />
    <Prose>
      <p>
        Two per-app settings in the dashboard (app overview, delivery settings). They are not SDK
        options, so they protect readers from every sender at once.
      </p>
    </Prose>
    <SimpleTable
      caption="Quiet hours and frequency cap"
      headers={['Setting', 'Effect']}
      rows={[
        [
          'Quiet hours',
          <>
            A start and end time (<M>22:00</M> to <M>07:00</M> may wrap midnight), checked in each
            device’s own time zone. A push that falls inside is held and delivered when they end.
          </>,
        ],
        [
          'Frequency cap',
          <>
            1 to 100 pushes per device per local day. Pushes over the cap get a <M>SKIPPED</M> log
            with <M>FREQUENCY_CAPPED</M>.
          </>,
        ],
      ]}
    />
    <Callout tone="signal" title="High urgency bypasses both">
      Send time-critical pushes (a one-time code, a ride arriving) with{' '}
      <M>urgency: &apos;high&apos;</M>. Use it sparingly, or readers will turn notifications off.
    </Callout>
  </DocSection>
);
