import React from 'react';
import { StatusBadge, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  OptionTable,
  Prose,
} from '@/features/docs/components/DocBlocks';

const STATUSES = [
  {
    status: 'PENDING',
    meaning: 'The worker picked the device and is sending to its push service.',
  },
  {
    status: 'SENT',
    meaning:
      'The browser’s push service accepted the message. It holds it until the browser is online (up to four weeks).',
  },
  {
    status: 'DELIVERED',
    meaning:
      'Your service worker received it and showed it, or passed it to an open tab. It does not mean the reader clicked it.',
  },
  {
    status: 'FAILED',
    meaning: 'The push service refused it, or the service worker hit an error. See the message.',
  },
];

const mono = 'font-mono text-xs';

export const Delivery: React.FC = () => (
  <DocSection id="delivery">
    <Prose>
      <p>
        Every notification is kept with one log line per device, so you can see exactly who got it.
        Open an app’s History tab and select a notification to see its devices, statuses and
        payload.
      </p>
    </Prose>

    <DocHeading id="delivery-flow" />
    <Prose>
      <ol>
        <li>
          <code>POST /push/send</code> stores the notification (encrypted at rest) and queues it.
          The API answers straight away.
        </li>
        <li>
          A background worker finds the app’s active devices, filtered by <code>externalUsers</code>{' '}
          if you gave any, and writes a <em>Pending</em> log line for each.
        </li>
        <li>
          It sends the message to each browser’s push service (Google, Mozilla, Apple, Microsoft),
          signed with the server’s VAPID key and encrypted for that browser.
        </li>
        <li>
          When the browser wakes your service worker, the worker reports back to{' '}
          <code>POST /sdk/track</code> with the log id it found in the payload.
        </li>
      </ol>
    </Prose>

    <DocHeading id="delivery-statuses" />
    <Table framed aria-label="Delivery statuses">
      <THead>
        <TR>
          <TH>Status</TH>
          <TH>Meaning</TH>
        </TR>
      </THead>
      <TBody>
        {STATUSES.map((s) => (
          <TR key={s.status}>
            <TD className="align-top">
              <StatusBadge status={s.status} />
            </TD>
            <TD className="min-w-[16rem] text-sm text-ink-soft">{s.meaning}</TD>
          </TR>
        ))}
      </TBody>
    </Table>
    <Prose>
      <p>
        A line that stays at <em>Sent</em> usually means the browser hasn’t been opened since, or
        the site uses an older service worker without delivery reports.
      </p>
    </Prose>

    <DocHeading id="delivery-failures" />
    <Prose>
      <p>
        Rate limits (HTTP 429), server errors and network errors from a push service are retried up
        to three times, waiting 1, 2 and 4 seconds. Other errors fail at once. The log line’s
        message starts with the reason:
      </p>
    </Prose>
    <OptionTable
      label="Prefix"
      hideType
      caption="Failure reasons"
      rows={[
        {
          name: 'SUBSCRIPTION_EXPIRED',
          children: (
            <>
              The push service answered 410: the browser unsubscribed or the user revoked
              permission. The device is deactivated automatically and gets nothing more until it
              registers again.
            </>
          ),
        },
        {
          name: 'TRANSIENT_ERROR',
          children: 'Still failing after the retries (rate limit, outage, network).',
        },
        {
          name: 'PERMANENT_ERROR',
          children:
            'Refused for good, for example a payload over the size limit or a malformed subscription.',
        },
        {
          name: 'SW_SHOW_NOTIFICATION_ERROR',
          children: (
            <>
              Reported by your service worker: the browser refused to show the notification (often
              because permission was revoked).
            </>
          ),
        },
        {
          name: 'SW_PROCESS_ERROR',
          children: 'Reported by your service worker: it threw while handling the push.',
        },
      ]}
    />
    <Prose>
      <p>
        You can also report a failure yourself from a customised worker: post{' '}
        <code>{'{ logId, status: "FAILED", errorMessage }'}</code> to{' '}
        <DocLink to="api-track">
          <code className={mono}>/sdk/track</code>
        </DocLink>
        .
      </p>
    </Prose>
  </DocSection>
);
