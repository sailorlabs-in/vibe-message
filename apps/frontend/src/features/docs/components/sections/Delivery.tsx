import React from 'react';
import { Callout, StatusBadge, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  M,
  Prose,
  SimpleTable,
} from '@/features/docs/components/DocBlocks';

const STATUSES: { status: string; setBy: React.ReactNode; meaning: React.ReactNode }[] = [
  {
    status: 'PENDING',
    setBy: 'Worker, before sending',
    meaning:
      'The worker picked this device and is handing the message to its push service. A log that stays here means the worker stopped mid-send.',
  },
  {
    status: 'SENT',
    setBy: 'Worker, after the push service accepts',
    meaning:
      'The push service (Google, Mozilla, Apple or Microsoft) accepted the message and will hold it until the browser is online, for up to four weeks.',
  },
  {
    status: 'DELIVERED',
    setBy: (
      <>
        Service worker, through <M>POST /sdk/track</M>
      </>
    ),
    meaning:
      'The service worker woke up, read the payload and showed it or passed it to an open tab. It does not mean the reader clicked it. Sets the delivered time.',
  },
  {
    status: 'FAILED',
    setBy: 'Worker, or the service worker',
    meaning: (
      <>
        The push service refused the message, or the service worker could not show it. The error
        message starts with a category such as <M>SUBSCRIPTION_EXPIRED</M>, <M>TRANSIENT_ERROR</M>,{' '}
        <M>PERMANENT_ERROR</M>, <M>SW_SHOW_NOTIFICATION_ERROR</M> or <M>SW_PROCESS_ERROR</M>.
      </>
    ),
  },
  {
    status: 'SKIPPED',
    setBy: 'Worker, instead of sending',
    meaning: (
      <>
        Not sent on purpose: the device was muted (<M>DEVICE_MUTED</M>) or had reached the
        app&apos;s daily frequency cap (<M>FREQUENCY_CAPPED</M>). See{' '}
        <DocLink to="opt-quiet">quiet hours and frequency cap</DocLink>.
      </>
    ),
  },
];

export const Delivery: React.FC = () => (
  <DocSection id="delivery">
    <Prose>
      <p>
        Every notification is stored with one log line per device, so you can see exactly which
        browsers got it. Open an app&apos;s History tab and select a notification to see its
        devices, statuses, errors and decrypted payload.
      </p>
    </Prose>

    <DocHeading id="delivery-flow" />
    <Prose>
      <ol>
        <li>
          <strong>Accept.</strong> <code>POST /push/send</code> decrypts the request with the
          app&apos;s secret key, validates it, stores a <code>notifications</code> row (payload
          encrypted at rest) and adds a <code>deliver-push</code> job to the queue. It answers
          before anything is sent, so the response always reports <code>sent: 0</code> and{' '}
          <code>failed: 0</code>.
        </li>
        <li>
          <strong>Pick devices.</strong> A worker takes the job, marks the notification as
          dispatched and loads the app&apos;s active devices, filtered by <code>externalUsers</code>
          , <code>topics</code> and <code>properties</code> when you gave any (see{' '}
          <DocLink to="tgt-server">targeting</DocLink>). No matching device means the job ends with
          no logs at all. Devices in the app&apos;s quiet hours are held until they end.
        </li>
        <li>
          <strong>Send.</strong> For every device, in parallel, it writes a <em>Pending</em> log,
          adds that log&apos;s id to the payload as <code>notificationLogId</code>, and sends it to
          the device&apos;s push service, encrypted for that browser (RFC 8291) and signed with the
          installation&apos;s VAPID key. Accepted becomes <em>Sent</em>, refused becomes{' '}
          <em>Failed</em>.
        </li>
        <li>
          <strong>Receive.</strong> When the browser wakes the service worker, it shows the
          notification (or hands it to an open tab) and reports <code>DELIVERED</code> or{' '}
          <code>FAILED</code> to <code>POST /sdk/track</code> with the log id.
        </li>
      </ol>
      <p>
        On a healthy installation, steps 1 to 3 take well under a second. Step 4 depends on the
        browser: a running desktop browser gets it in about a second, a sleeping phone may get it
        minutes later.
      </p>
    </Prose>

    <DocHeading id="delivery-statuses" />
    <Table framed aria-label="Delivery statuses">
      <THead>
        <TR>
          <TH>Status</TH>
          <TH>Set by</TH>
          <TH>Meaning</TH>
        </TR>
      </THead>
      <TBody>
        {STATUSES.map((s) => (
          <TR key={s.status}>
            <TD className="align-top">
              <StatusBadge status={s.status} />
            </TD>
            <TD className="min-w-[9rem] align-top text-sm text-ink-soft">{s.setBy}</TD>
            <TD className="min-w-[16rem] align-top text-sm text-ink-soft">{s.meaning}</TD>
          </TR>
        ))}
      </TBody>
    </Table>
    <Prose>
      <ul>
        <li>
          With the 1.2 service worker, clicks and dismissals are recorded on the log too (clicked
          time, the action button id, dismissed time) through <M>POST /sdk/track-event</M>. A click
          on a log still marked <em>Sent</em> also marks it <em>Delivered</em>.
        </li>
        <li>
          A notification sent to a tab in the foreground is reported as <em>Delivered</em> even
          though the browser did not show a system notification.
        </li>
        <li>
          Silent notifications are reported as <em>Delivered</em> when the service worker receives
          them, whether or not a tab was open to take the data.
        </li>
        <li>
          A browser that is offline for good keeps the log at <em>Sent</em> forever: push services
          do not report back.
        </li>
        <li>
          A receipt can move a log from <em>Delivered</em> to <em>Failed</em> or back: the last
          report wins.
        </li>
      </ul>
    </Prose>
    <Callout tone="signal" title="Known issue: receipts that arrive too early">
      The worker writes all logs of a notification in one database transaction that is committed
      after the last device is done, including retries. A service worker that reports back before
      that commit updates nothing, and its log stays at <em>Sent</em>. Notifications to many devices
      or to one slow push service are the most affected, so read <em>Sent</em> as &ldquo;probably
      delivered&rdquo; until this is fixed.
    </Callout>

    <DocHeading id="delivery-retries" />
    <Prose>
      <p>There are two layers of retries:</p>
    </Prose>
    <SimpleTable
      caption="Retry layers"
      headers={['Layer', 'When', 'How']}
      rows={[
        [
          'Per device',
          <>
            The push service answers <M>429</M> or <M>5xx</M>, or the connection fails with{' '}
            <M>ECONNRESET</M>, <M>ETIMEDOUT</M> or <M>ENOTFOUND</M>
          </>,
          'Up to 3 retries for that device, after 1, 2 and 4 seconds. Other 4xx answers are not retried.',
        ],
        [
          'Whole job',
          'Something outside a single send fails, such as the database or Redis',
          'BullMQ retries the job up to 3 attempts in total with exponential backoff starting at 3 seconds. The transaction is rolled back first, so devices that already received the message may get it again.',
        ],
      ]}
    />
    <Prose>
      <p>
        A device that still fails after its retries is logged as <em>Failed</em>; the other devices
        are not affected. Failed jobs are kept in Redis for a week (at most 5,000), completed jobs
        for a day (at most 1,000).
      </p>
    </Prose>

    <DocHeading id="delivery-expired" />
    <SimpleTable
      caption="Push service answers"
      headers={['Answer', 'Logged as', 'Device']}
      rows={[
        [
          <M key="a">201</M>,
          <>
            <M>SENT</M>
          </>,
          'Stays active.',
        ],
        [
          <M key="a">410 Gone</M>,
          <>
            <M>FAILED</M>, <M>SUBSCRIPTION_EXPIRED: …</M>
          </>,
          'Deactivated at once. It no longer receives pushes and is skipped by every later send.',
        ],
        [
          <M key="a">404 Not Found</M>,
          <>
            <M>FAILED</M>, <M>PERMANENT_ERROR: …</M>
          </>,
          'Stays active, so it fails again on every send until it is unregistered or the subscribers list is cleared.',
        ],
        [
          <M key="a">400, 401, 403, 413</M>,
          <>
            <M>FAILED</M>, <M>PERMANENT_ERROR: …</M>
          </>,
          'Stays active. 401 and 403 usually mean a VAPID key mismatch, 413 a payload over 4 KB.',
        ],
        [
          <M key="a">429, 5xx</M>,
          <>
            <M>FAILED</M>, <M>TRANSIENT_ERROR: …</M> after 3 retries
          </>,
          'Stays active.',
        ],
      ]}
    />
    <Prose>
      <p>
        Subscriptions expire when the user clears site data, revokes permission, reinstalls the
        browser, or when the browser rotates them. The device comes back the next time your page
        calls <code>registerDevice</code> for that user, which is why calling it again on every
        sign-in is a good habit. See <DocLink to="faq-expired">many failures with 410</DocLink> for
        clean-up advice.
      </p>
    </Prose>

    <DocHeading id="delivery-queues" />
    <Prose>
      <p>
        The gateway only writes rows and adds jobs. Everything that talks to the outside world runs
        in the worker, on BullMQ queues in Redis. Several workers can share the same Redis and
        database: each job is taken by one of them.
      </p>
    </Prose>
    <SimpleTable
      caption="Queues"
      headers={['Queue', 'Jobs', 'Concurrency and retries']}
      rows={[
        [
          <M key="q">push-notification</M>,
          <>
            <M>deliver-push</M>, one per notification
          </>,
          <>
            <M>PUSH_WORKER_CONCURRENCY</M> jobs at once per worker (default 5); 3 attempts,
            exponential from 3 s
          </>,
        ],
        [
          <M key="q">scheduler-cron</M>,
          <>
            <M>timezone-drip-scheduler</M> every minute, <M>midnight-cleanup</M> at 00:00
          </>,
          '2 attempts, 5 s apart. Registered by the worker when it starts.',
        ],
        [
          <M key="q">mail-queue</M>,
          <>
            <M>send-mail</M>
          </>,
          '3 attempts, exponential from 5 s',
        ],
        [
          <M key="q">http-cron-queue</M>,
          <>
            <M>execute-http-cron</M>, one repeatable job per cron job
          </>,
          '5 at once per worker; 1 attempt (the job has its own retries)',
        ],
      ]}
    />
    <Prose>
      <p>
        The minute scheduler and the midnight clean-up run on the worker&apos;s clock, so the
        clean-up happens at midnight in the worker container&apos;s time zone, usually UTC. When a
        worker starts, it also moves any jobs left in the old <code>vibe:push_queue</code> Redis
        list (from versions before BullMQ) into the push queue, so nothing is lost on upgrade.
      </p>
    </Prose>
  </DocSection>
);
