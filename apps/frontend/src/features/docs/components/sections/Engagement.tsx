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
} from '@/features/docs/components/DocBlocks';

/** SDK 1.2: the per-user inbox and its user hash. */
export const Inbox: React.FC = () => (
  <DocSection id="inbox">
    <Prose>
      <p>
        Every visible push is also kept as an inbox item for each user it reached, so you can show a
        notification center that works for people who blocked push, were offline or dismissed the
        notification.
      </p>
    </Prose>

    <DocHeading id="inbox-hash" />
    <Prose>
      <p>
        The browser only holds your public key, which anyone can read from your site. If it were
        enough to read an inbox, anyone who knew or guessed a user id could read that user’s
        notifications. So inbox calls also need a <strong>user hash</strong>: an HMAC-SHA256 of the
        user id keyed with your secret key. Only your server can make it, after it has signed the
        user in.
      </p>
    </Prose>
    <CodeBlock
      samples={{
        label: 'server.ts',
        language: 'ts',
        code: `// e.g. in your /me endpoint, after authenticating the request
const userHash = vibe.createUserHash(user.id);
return { id: user.id, name: user.name, vibeUserHash: userHash };`,
      }}
    />
    <Callout tone="bad" title="Never make the hash in the browser">
      Making it there would mean shipping the secret key, which also lets anyone send pushes as you.
      A wrong hash answers <M>inbox.invalid-user-hash</M> (401).
    </Callout>

    <DocHeading id="inbox-client" />
    <CodeBlock
      samples={{
        label: 'inbox.ts',
        language: 'ts',
        code: `const { items, unreadCount } = await client.getInbox({ userHash, limit: 20 });

// Next page: items older than the last one
const older = await client.getInbox({ userHash, before: items[items.length - 1].notificationId });

await client.markInboxRead({ userHash, notificationIds: [items[0].notificationId] });
await client.markInboxRead({ userHash }); // everything`,
      }}
    />
    <div className="max-w-sm space-y-2">
      <NotificationCard
        appName="Inbox"
        title="Your order has shipped"
        body="Arriving Friday. Track it from your orders page."
        icon="📦"
        time="2h ago"
        unread
      />
      <Caption>An unread inbox item. Clicking a push, or marking it read, clears the dot.</Caption>
    </div>
    <OptionTable
      label="Field"
      caption="Inbox item"
      rows={[
        { name: 'notificationId', type: 'number', children: 'Also the pagination cursor.' },
        {
          name: 'title, body, icon, image, click_action, data',
          type: '',
          children: 'The notification content.',
        },
        { name: 'createdAt', type: 'string', children: 'ISO time it was sent.' },
        { name: 'readAt', type: 'string | null', children: 'Null while unread.' },
        { name: 'clickedAt', type: 'string | null', children: 'Set when the push was clicked.' },
      ]}
    />
    <Prose>
      <p>
        Silent, cancelled and skipped notifications are left out. <code>limit</code> is 1 to 100
        (default 20).
      </p>
    </Prose>

    <DocHeading id="inbox-widget" />
    <CodeBlock
      samples={{
        label: 'bell.ts',
        language: 'ts',
        code: `const unmount = client.mountInbox(document.getElementById('bell')!, {
  userHash,
  title: 'Notifications',
  pollInterval: 60_000, // 0 turns polling off
});`,
      }}
    />
    <Prose>
      <p>
        A bell button with an unread badge and a dropdown list. Clicking an item opens its{' '}
        <code>click_action</code> unless you pass <code>onItemClick</code>. In React, use{' '}
        <DocLink to="react-components">
          <code>&lt;VibeInbox&gt;</code>
        </DocLink>
        .
      </p>
    </Prose>
  </DocSection>
);

/** SDK 1.2: soft-ask, preference center, foreground toasts and the iOS install guide. */
export const Widgets: React.FC = () => (
  <DocSection id="widgets">
    <Prose>
      <p>
        Small widgets built into the browser client: plain DOM with no dependencies, keyboard
        accessible, light or dark from the <code>theme</code> option or the system setting. They are
        safe to import during server rendering and each <code>mount*</code> call returns an unmount
        function.
      </p>
    </Prose>

    <DocHeading id="ui-soft-ask" />
    <CodeBlock
      samples={{
        label: 'soft-ask.ts',
        language: 'ts',
        code: `const result = await client.showSoftAsk({
  title: 'Get order updates?',
  message: 'Only shipping and delivery news. Turn it off any time.',
  externalUserId: user.id, // also registers the device on "Allow"
  askAgainAfterDays: 7,
});
// 'granted' | 'denied' | 'later' | 'dismissed' | 'unsupported'`,
      }}
    />
    <Prose>
      <p>
        Browsers show their own permission prompt once; a “Block” is hard to undo. The soft ask
        explains first and only opens the real prompt on “Allow”. It is not shown when permission is
        already granted or denied, or within <code>askAgainAfterDays</code> of a “Later”.
      </p>
    </Prose>

    <DocHeading id="ui-preferences" />
    <CodeBlock
      samples={{
        label: 'preferences.ts',
        language: 'ts',
        code: `client.mountPreferenceCenter(document.getElementById('prefs')!, {
  categories: [
    { topic: 'product-updates', label: 'Product updates', defaultOn: true },
    { topic: 'offers', label: 'Offers', description: 'At most one a week' },
    { topic: 'tips', label: 'Tips' },
  ],
  allowPause: true, // "Pause for 1 h / 8 h / 24 h", uses mute()
  onChange: (topics) => console.log(topics),
});`,
      }}
    />

    <DocHeading id="ui-toasts" />
    <CodeBlock
      samples={{
        label: 'toasts.ts',
        language: 'ts',
        code: `initNotificationClient({
  appId,
  publicKey,
  foregroundToasts: { position: 'top-right', duration: 6000, theme: 'auto' }, // or true
});`,
      }}
    />
    <Prose>
      <p>
        While a tab is visible the service worker hands pushes to the page instead of the system.
        With <code>foregroundToasts</code> the client shows them as an in-page toast; clicking it
        opens <code>click_action</code>. <code>onMessage</code> still runs.
      </p>
    </Prose>

    <DocHeading id="ui-ios" />
    <CodeBlock
      samples={{
        label: 'ios.ts',
        language: 'ts',
        code: `const { platform, standalone, needsInstallForPush } = client.getInstallState();
if (needsInstallForPush) {
  client.showInstallGuide({ title: 'Add to Home Screen for alerts' });
}`,
      }}
    />
    <Prose>
      <p>
        Safari on iPhone and iPad (iOS 16.4+) only allows push for sites added to the Home Screen.{' '}
        <code>needsInstallForPush</code> is true there until the site runs installed; the guide
        shows the Share, “Add to Home Screen” steps. Your site needs a web app manifest with{' '}
        <code>display: &quot;standalone&quot;</code>. See also{' '}
        <DocLink to="faq-ios">iPhone and iPad</DocLink>.
      </p>
    </Prose>
  </DocSection>
);
