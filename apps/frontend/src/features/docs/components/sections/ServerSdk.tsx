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
import { CLOUD_API } from '@/features/docs/docsNav';

const SIGNATURES = `function initServerClient(options: ServerInitOptions): NotificationServerClient;

interface ServerInitOptions {
  appId: string;
  secretKey: string;
  baseUrl?: string; // default '${CLOUD_API}'
}

interface NotificationData<TData = Record<string, any>> {
  title?: string;        // required by the API unless the push is silent
  body?: string;
  icon?: string;
  image?: string;
  click_action?: string;
  data?: TData | string;
  // 1.2: actions, badge, tag, renotify, requireInteraction, vibrate, timestamp, lang, dir
}

interface SendOptions {
  externalUsers?: string[];
  topics?: string[];                                   // 1.2
  properties?: Record<string, DevicePropertyValue | DevicePropertyValue[]>; // 1.2
  scheduledAt?: string | Date;
  ttl?: number;                                        // 1.2
  urgency?: 'very-low' | 'low' | 'normal' | 'high';    // 1.2
  collapseKey?: string;                                // 1.2
  idempotencyKey?: string;                             // 1.2
}

class NotificationServerClient {
  constructor(options: ServerInitOptions);

  notification<TData>(options: { notificationData: NotificationData<TData> } & SendOptions): Promise<SendResult>;
  silentNotification(options: { data: Record<string, any> } & SendOptions): Promise<SendResult>;

  // 1.2
  sendEach(messages: BatchMessage[]): Promise<BatchResultItem[]>;
  getNotification(id: number, options?: { includeLogs?: boolean }): Promise<NotificationStatus>;
  getDeliveryStats(id: number): Promise<NotificationStats>;
  cancelScheduled(id: number): Promise<{ notificationId: number; cancelled: true }>;
  createUserHash(externalUserId: string): string;
}

interface SendResult { notificationId: number; sent: number; failed: number; message: string }`;

export const ServerSdk: React.FC = () => (
  <DocSection id="server-sdk">
    <Prose>
      <p>
        The Node.js half of <code>vibe-message</code>. Each call encrypts the request with your
        secret key and posts it to <code>POST /push/send</code>. It keeps no connection open and
        holds no state besides its three options, so create one instance at startup and share it.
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
  // baseUrl: 'https://push.example.com/api', // self-hosted installs only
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
      showDefault
      rows={[
        { name: 'appId', type: 'string', required: true, children: 'Your app’s App ID.' },
        {
          name: 'secretKey',
          type: 'string',
          required: true,
          children:
            'Your app’s secret key. Read it from an environment variable or a secret manager. It never leaves your server: it is only used as the encryption key.',
        },
        {
          name: 'baseUrl',
          type: 'string',
          def: CLOUD_API,
          children: (
            <>
              API root including <M>/api</M>, without a trailing slash.
            </>
          ),
        },
      ]}
    />
    <Prose>
      <p>
        The SDK needs a global <code>fetch</code> (Node.js 18+). It doesn’t validate options up
        front: a wrong key only shows up as an error on the first send.
      </p>
    </Prose>

    <DocHeading id="server-send" />
    <CodeBlock
      samples={{
        label: 'send.ts',
        language: 'ts',
        code: `const result = await vibe.notification({
  notificationData: {
    title: 'New comment on your post',
    body: 'Priya: "This is exactly what I needed, thanks!"',
    icon: 'https://example.com/icons/comment-192.png',
    click_action: 'https://example.com/posts/381#comments',
    data: { postId: 381, commentId: 9921 },
  },
  externalUsers: ['user_123'],
});
// result: { notificationId: 4821, sent: 0, failed: 0, message: '...' }`,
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
    <OptionTable
      caption="notification options"
      rows={[
        {
          name: 'notificationData',
          type: 'NotificationData',
          required: true,
          children: (
            <>
              The visible notification. <M>title</M> is optional in the type but required by the
              API. Every field is described in <DocLink to="payload-fields">payload fields</DocLink>
              .
            </>
          ),
        },
        {
          name: 'externalUsers',
          type: 'string[]',
          children: (
            <>
              User ids to send to. Omit, or pass <M>[]</M>, to send to every active device of the
              app. See <DocLink to="server-targeting">choosing recipients</DocLink>.
            </>
          ),
        },
        {
          name: 'scheduledAt',
          type: 'string | Date',
          children: (
            <>
              Send later. See <DocLink to="server-schedule">scheduledAt</DocLink>.
            </>
          ),
        },
      ]}
    />

    <DocHeading id="server-targeting" />
    <Prose>
      <ul>
        <li>
          Each id in <code>externalUsers</code> matches every <strong>active</strong> device
          registered with exactly that string, so one person on a laptop and a phone gets it on
          both. Ids are case-sensitive.
        </li>
        <li>
          Ids with no active device are skipped silently: no error, and no log line in history.
          Repeating an id in the list does not send twice.
        </li>
        <li>
          Without <code>externalUsers</code> the notification goes to every device that is active
          when the worker delivers it, not when you called the API.
        </li>
        <li>
          The request body is limited to about 100 KB, which fits a few thousand ids. Split larger
          audiences into several calls, or leave the list out to reach everyone.
        </li>
      </ul>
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
        {
          label: 'Batches',
          language: 'ts',
          code: `const ids: string[] = await db.users.allIdsWithPushEnabled();
for (let i = 0; i < ids.length; i += 1000) {
  await vibe.notification({
    notificationData: { title: 'Spring sale starts now' },
    externalUsers: ids.slice(i, i + 1000),
  });
}`,
        },
      ]}
    />

    <DocHeading id="server-silent" />
    <Prose>
      <p>
        <code>silentNotification</code> sends <code>{'{ data, silent: true }'}</code> with no title.
        Nothing is shown; every open tab of your site receives <code>data</code> in{' '}
        <code>onSilentMessage</code>. Use it to tell a page to refresh.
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
    <OptionTable
      caption="silentNotification options"
      rows={[
        {
          name: 'data',
          type: 'Record<string, any>',
          required: true,
          children: 'Your values. Keep it small (see size limits).',
        },
        { name: 'externalUsers', type: 'string[]', children: 'Same as notification().' },
        { name: 'scheduledAt', type: 'string | Date', children: 'Same as notification().' },
      ]}
    />
    <Callout tone="signal" title="Silent pushes only reach open tabs">
      If no tab of your site is open, the data is dropped, yet the device is still logged as{' '}
      <M>DELIVERED</M>. Browsers also expect pushes to show something: Chrome may display its own
      “site updated in the background” notice, and Safari and Firefox can stop delivering to a site
      that sends many invisible pushes. Use silent pushes for people who are active.
    </Callout>

    <DocHeading id="server-schedule" />
    <Prose>
      <p>
        <code>scheduledAt</code> accepts a <code>Date</code> (serialised as an ISO 8601 UTC string)
        or any string <code>new Date()</code> can parse. Include a zone in strings (<code>Z</code>{' '}
        or <code>+05:30</code>); without one, the server reads the time in its own zone.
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
    <Callout tone="signal" title="How far ahead you can schedule">
      Any time in the future works. Up to 24 hours ahead it is sent at that second; further ahead
      the per-minute scheduler sends it in the minute it falls due. See{' '}
      <DocLink to="scheduling-issue">how each push is sent once</DocLink>.
    </Callout>

    <DocHeading id="server-response" />
    <Prose>
      <p>
        Both methods resolve as soon as the notification is stored, with the <code>data</code> part
        of the API response:
      </p>
    </Prose>
    <SimpleTable
      caption="Resolved value"
      headers={['Field', 'Value']}
      codeColumn={0}
      rows={[
        ['notificationId', 'Id of the notification in your history.'],
        ['sent', 'Always 0: delivery happens afterwards, in the worker.'],
        ['failed', 'Always 0, for the same reason.'],
        [
          'message',
          <>
            <M>Notification queued for delivery in background</M> for immediate sends and for
            schedules within 24 hours; <M>Notification sent to 0 device(s), 0 failed</M> for any
            other schedule.
          </>,
        ],
      ]}
    />
    <Prose>
      <p>
        Per-device results appear in the app’s History tab within seconds (see{' '}
        <DocLink to="delivery">delivery and tracking</DocLink>).
      </p>
    </Prose>

    <DocHeading id="server-errors" />
    <Prose>
      <p>
        When the response isn’t a 2xx with <code>success: true</code>, the promise rejects with an{' '}
        <code>Error</code> whose message is the API’s <code>message</code> (or{' '}
        <code>Failed to send notification via Vibe Message Server</code> if there is none). A
        response that isn’t JSON, such as a proxy’s HTML error page, rejects with a{' '}
        <code>SyntaxError</code>, and network failures reject with <code>fetch</code>’s own error.
      </p>
    </Prose>
    <SimpleTable
      caption="Common server SDK errors"
      headers={['Message', 'Cause and fix']}
      rows={[
        [
          'Invalid payload encryption',
          'The secret key doesn’t belong to this App ID, or it was rotated. Copy it again from the dashboard.',
        ],
        [
          'App not found',
          'Unknown App ID, or the app is switched off (inactive apps answer the same way).',
        ],
        ['notification.title is required', 'notificationData has no title.'],
        ['Too many requests. Please slow down.', 'Rate limit (100 per minute by default).'],
        [
          'Internal server error',
          'Server fault. Retry later; the error’s correlation id is in the x-request-id header if you call the REST API directly.',
        ],
      ]}
    />
    <CodeBlock
      samples={{
        label: 'handle-errors.ts',
        language: 'ts',
        code: `async function notify(userId: string, title: string) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await vibe.notification({
        notificationData: { title },
        externalUsers: [userId],
      });
    } catch (err) {
      const message = (err as Error).message;
      const retryable = /Too many requests|Internal server error|fetch failed/.test(message);
      if (!retryable || attempt === 3) {
        logger.warn({ err, userId }, 'push not sent'); // don't fail the caller
        return null;
      }
      await new Promise((r) => setTimeout(r, attempt * 2000));
    }
  }
}`,
      }}
    />
    <Prose>
      <p>
        The SDK doesn’t retry. Pass an <DocLink to="opt-idempotency">idempotencyKey</DocLink> (SDK
        1.2) so a retry after a timeout can’t create a second notification. Errors carry{' '}
        <code>code</code> (the API’s <code>errorCode</code>) and <code>status</code>.
      </p>
    </Prose>

    <DocHeading id="server-reference" />
    <CodeBlock samples={{ label: 'Type signatures', language: 'ts', code: SIGNATURES }} />
  </DocSection>
);
