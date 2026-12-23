import React from 'react';
import { Callout, CodeBlock, NotificationCard } from '@/components/ui';
import {
  Caption,
  DocHeading,
  DocLink,
  DocSection,
  OptionTable,
  Prose,
} from '@/features/docs/components/DocBlocks';
import { CLOUD_API } from '@/features/docs/docsNav';

const mono = 'font-mono text-xs';

export const ServerSdk: React.FC = () => (
  <DocSection id="server-sdk">
    <Prose>
      <p>
        The Node.js half of <code>vibe-message</code>. It encrypts each request with your secret key
        and posts it to the API. It uses the global <code>fetch</code>, so it needs Node.js 18 or
        later (or any runtime with <code>fetch</code>).
      </p>
    </Prose>

    <DocHeading id="server-init" />
    <CodeBlock
      samples={[
        {
          label: 'ES modules',
          language: 'ts',
          code: `import { initServerClient } from 'vibe-message';

export const vibe = initServerClient({
  appId: process.env.VIBE_APP_ID!,
  secretKey: process.env.VIBE_SECRET_KEY!,
  // baseUrl: 'https://push.example.com/api', // only for self-hosted installs
});`,
        },
        {
          label: 'CommonJS',
          language: 'js',
          code: `const { initServerClient } = require('vibe-message');

const vibe = initServerClient({
  appId: process.env.VIBE_APP_ID,
  secretKey: process.env.VIBE_SECRET_KEY,
});

module.exports = { vibe };`,
        },
      ]}
    />
    <OptionTable
      caption="initServerClient options"
      rows={[
        { name: 'appId', type: 'string', required: true, children: 'Your app’s App ID.' },
        {
          name: 'secretKey',
          type: 'string',
          required: true,
          children: 'Your app’s secret key. Read it from an environment variable.',
        },
        {
          name: 'baseUrl',
          type: 'string',
          children: (
            <>
              API root, including <code className={mono}>/api</code>. Defaults to{' '}
              <code className={mono}>{CLOUD_API}</code>.
            </>
          ),
        },
      ]}
    />

    <DocHeading id="server-send" />
    <CodeBlock
      samples={{
        label: 'send.ts',
        language: 'ts',
        code: `await vibe.notification({
  notificationData: {
    title: 'New comment on your post',
    body: 'Priya: "This is exactly what I needed, thanks!"',
    icon: 'https://example.com/icons/comment.png',
    click_action: 'https://example.com/posts/381#comments',
    data: { postId: 381, commentId: 9921 },
  },
  externalUsers: ['user_123'],
});`,
      }}
    />
    <div className="max-w-sm space-y-2">
      <NotificationCard
        appName="example.com"
        title="New comment on your post"
        body={'Priya: "This is exactly what I needed, thanks!"'}
        icon="💬"
        time="now"
      />
      <Caption>The same notification as the reader sees it. Clicking it opens the post.</Caption>
    </div>
    <Prose>
      <p>
        <code>title</code> is required. Every field is described in{' '}
        <DocLink to="payload">notification payload</DocLink>.
      </p>
    </Prose>

    <DocHeading id="server-targeting" />
    <Prose>
      <p>
        <code>externalUsers</code> is a list of the user ids you passed to{' '}
        <code>registerDevice</code>. The notification goes to every active device of each of those
        users, so a person signed in on a laptop and a phone gets it on both. Ids with no active
        device are skipped without an error.
      </p>
      <p>
        Leave <code>externalUsers</code> out (or pass an empty array) to send to every active device
        of the app.
      </p>
    </Prose>
    <CodeBlock
      samples={[
        {
          label: 'Some users',
          language: 'ts',
          code: `await vibe.notification({
  notificationData: { title: 'Your team has 3 new tasks' },
  externalUsers: ['user_123', 'user_456', 'user_789'],
});`,
        },
        {
          label: 'Everyone',
          language: 'ts',
          code: `await vibe.notification({
  notificationData: {
    title: 'Scheduled maintenance tonight',
    body: 'We will be offline from 02:00 to 02:30 UTC.',
  },
});`,
        },
      ]}
    />

    <DocHeading id="server-silent" />
    <Prose>
      <p>
        A silent notification carries data only. Nothing is shown; open tabs of your site receive it
        in <code>onSilentMessage</code>. Use it to tell a page to refresh.
      </p>
    </Prose>
    <CodeBlock
      samples={{
        label: 'silent.ts',
        language: 'ts',
        code: `await vibe.silentNotification({
  data: { type: 'REFRESH_CHAT', chatId: 'chat_456' },
  externalUsers: ['user_123'],
});`,
      }}
    />
    <Callout tone="signal" title="Only open tabs receive silent pushes">
      If none of your tabs is open, the data is dropped. Some browsers (Chrome in particular) expect
      every push to show something and may display their own generic notice when a push shows
      nothing, so don’t send silent pushes at a high rate to users who are away.
    </Callout>

    <DocHeading id="server-schedule" />
    <Prose>
      <p>
        Pass <code>scheduledAt</code> as a <code>Date</code> or an ISO 8601 string to send later.
        Both <code>notification</code> and <code>silentNotification</code> accept it. Include a time
        zone in strings (<code>Z</code> or an offset), otherwise the server reads the time in its
        own zone.
      </p>
    </Prose>
    <CodeBlock
      samples={[
        {
          label: 'Date',
          language: 'ts',
          code: `await vibe.notification({
  notificationData: { title: 'Your trial ends tomorrow' },
  externalUsers: ['user_123'],
  scheduledAt: new Date(Date.now() + 23 * 60 * 60 * 1000), // in 23 hours
});`,
        },
        {
          label: 'ISO string',
          language: 'ts',
          code: `await vibe.notification({
  notificationData: { title: 'The live session starts in 15 minutes' },
  scheduledAt: '2026-05-25T14:15:00+05:30',
});`,
        },
      ]}
    />
    <Prose>
      <p>
        See <DocLink to="scheduling">scheduled notifications</DocLink> for how precise the timing is
        and how to cancel one.
      </p>
    </Prose>

    <DocHeading id="server-response" />
    <Prose>
      <p>
        Both methods resolve as soon as the notification is stored and queued, with the{' '}
        <code>data</code> part of the API response:
      </p>
    </Prose>
    <CodeBlock
      samples={{
        label: 'Resolved value',
        language: 'json',
        code: `{
  "notificationId": 4821,
  "sent": 0,
  "failed": 0,
  "message": "Notification queued for delivery in background"
}`,
      }}
    />
    <Prose>
      <p>
        Delivery happens afterwards, so <code>sent</code> and <code>failed</code> are always{' '}
        <code>0</code> here. Per-device results appear in the app’s History tab.
      </p>
      <p>
        On a failure the promise rejects with an <code>Error</code> whose message is the API’s
        message, for example <code>Invalid payload encryption</code> (wrong secret key) or{' '}
        <code>app is not activated</code>. See <DocLink to="errors">errors</DocLink>.
      </p>
    </Prose>
    <CodeBlock
      samples={{
        label: 'handle-errors.ts',
        language: 'ts',
        code: `try {
  const { notificationId } = await vibe.notification({
    notificationData: { title: 'Payment received' },
    externalUsers: [order.userId],
  });
  logger.info({ notificationId }, 'push queued');
} catch (err) {
  // Don't fail the request that triggered the push
  logger.warn({ err }, 'push not sent');
}`,
      }}
    />

    <DocHeading id="server-reference" />
    <OptionTable
      label="Method"
      caption="Server SDK methods"
      rows={[
        {
          name: 'initServerClient(options)',
          type: 'NotificationServerClient',
          children: 'Creates a server client. Options: appId, secretKey, baseUrl.',
        },
        {
          name: 'notification(options)',
          type: 'Promise<data>',
          children: (
            <>
              Sends a visible notification. Options: <code className={mono}>notificationData</code>{' '}
              (required), <code className={mono}>externalUsers</code>,{' '}
              <code className={mono}>scheduledAt</code>.
            </>
          ),
        },
        {
          name: 'silentNotification(options)',
          type: 'Promise<data>',
          children: (
            <>
              Sends data without a visible notification. Options: <code className={mono}>data</code>{' '}
              (required), <code className={mono}>externalUsers</code>,{' '}
              <code className={mono}>scheduledAt</code>.
            </>
          ),
        },
      ]}
    />
  </DocSection>
);
