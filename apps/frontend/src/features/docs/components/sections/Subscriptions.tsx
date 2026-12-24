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

/** SDK 1.2: support check, subscription refresh, login/logout and click handling. */
export const Subscriptions: React.FC = () => (
  <DocSection id="subscriptions">
    <Prose>
      <p>
        Version 1.2 of the browser client keeps a device row healthy over time: it checks what the
        browser supports, follows rotated subscriptions, switches users cleanly and tells your page
        when a notification is clicked. Everything here needs the 1.2 service worker (see{' '}
        <DocLink to="upgrading">upgrading from 1.1</DocLink>).
      </p>
    </Prose>

    <DocHeading id="sub-support" />
    <CodeBlock
      samples={{
        label: 'support.ts',
        language: 'ts',
        code: `import { isSupported, NotificationClient } from 'vibe-message';

if (!isSupported()) {
  // No service worker, PushManager or Notification, or not HTTPS / localhost.
  hidePushSettings();
}
NotificationClient.isSupported(); // the same check as a static method

client.getPermissionState(); // 'granted' | 'denied' | 'default' | 'unsupported'
await client.requestPermission(); // prompts only while 'default'; registers nothing`,
      }}
    />
    <Prose>
      <p>
        The first two are synchronous and safe to call before registering. Every <code>on*</code>{' '}
        listener method now returns a function that removes the listener. Ask for permission only
        after a click; the <DocLink to="ui-soft-ask">soft-ask prompt</DocLink> does this for you.
      </p>
    </Prose>

    <DocHeading id="sub-refresh" />
    <Prose>
      <p>
        Browsers sometimes replace a push subscription with a new endpoint. Pushes to the old one
        then fail with 410 and the device would be switched off. Two things prevent that:
      </p>
      <ul>
        <li>
          The service worker handles <code>pushsubscriptionchange</code>: it subscribes again when
          the browser didn’t, then posts the old endpoint and the new subscription to{' '}
          <code>POST /sdk/refresh-subscription</code>. The user id, topics and properties stay on
          the device.
        </li>
        <li>
          The client runs <code>syncSubscription()</code> when it starts (turn it off with{' '}
          <code>autoSync: false</code>). It compares the current endpoint with the one saved at
          registration and reports a change.
        </li>
      </ul>
    </Prose>
    <CodeBlock
      samples={{
        label: 'sync.ts',
        language: 'ts',
        code: `const updated = await client.syncSubscription(); // true when the gateway was updated`,
      }}
    />

    <DocHeading id="sub-login" />
    <CodeBlock
      samples={{
        label: 'auth.ts',
        language: 'ts',
        code: `// After sign-in. Removes the previous user's device row on this browser, if any.
await client.login(user.id);
client.getExternalUserId(); // user.id

// On sign-out: unregisters this browser and forgets the user.
await client.logout();`,
      }}
    />
    <Prose>
      <p>
        <code>login</code> takes the same options as <code>registerDevice</code> apart from the user
        id. The user id and endpoint are kept in <code>localStorage</code> under{' '}
        <code>vibe-message:&lt;appId&gt;</code>, so topic, property and mute calls work after a
        reload. <code>registerDevice</code> and <code>unregisterDevice</code> still work as before.
      </p>
    </Prose>

    <DocHeading id="sub-clicks" />
    <CodeBlock
      samples={{
        label: 'clicks.ts',
        language: 'ts',
        code: `client.onNotificationClick(({ action, url, payload, notificationLogId }) => {
  if (action === 'reply') {
    openReplyBox(payload.data);
  } else {
    router.push(new URL(url).pathname);
  }
});`,
      }}
    />
    <OptionTable
      label="Field"
      caption="Click event"
      rows={[
        {
          name: 'action',
          type: 'string | undefined',
          children: (
            <>
              The <DocLink to="rich-actions">action button</DocLink> id, or undefined when the
              notification itself was clicked.
            </>
          ),
        },
        {
          name: 'url',
          type: 'string',
          children: (
            <>
              Absolute URL that was opened or focused: the button’s <M>url</M>, else{' '}
              <M>click_action</M>, else <M>/</M>.
            </>
          ),
        },
        { name: 'payload', type: 'NotificationPayload', children: 'The full payload.' },
        {
          name: 'notificationLogId',
          type: 'number',
          children: 'Delivery log id, for your own analytics.',
        },
      ]}
    />
    <Callout title="Clicks are recorded for you">
      The service worker also posts the click (and any dismissal) to <M>POST /sdk/track-event</M>,
      so history shows who clicked, and which button, without code on your side.{' '}
      <M>onBackgroundMessage</M> still fires for older code.
    </Callout>
  </DocSection>
);
