import React from 'react';
import { RiCheckLine, RiSubtractLine } from '@remixicon/react';
import { Callout, CodeBlock, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  M,
  OptionTable,
  Prose,
  SimpleTable,
} from '@/features/docs/components/DocBlocks';

type Access = [owner: boolean, moderator: boolean, viewer: boolean];

const PERMISSIONS: Array<{ action: string; access: Access }> = [
  { action: 'See the app, its keys, devices, history and logs', access: [true, true, true] },
  { action: 'See the members list', access: [true, true, true] },
  { action: 'Send and schedule notifications from the dashboard', access: [true, true, false] },
  { action: 'Edit name and description, switch the app on or off', access: [true, true, false] },
  { action: 'Save the drip campaign', access: [true, true, false] },
  { action: 'Delete or cancel notifications, clear history', access: [true, true, false] },
  { action: 'Clear subscribers', access: [true, true, false] },
  { action: 'Rotate the secret key', access: [true, false, false] },
  { action: 'Share the app, change roles, remove members', access: [true, false, false] },
  { action: 'Delete the app', access: [true, false, false] },
];

const Mark: React.FC<{ on: boolean }> = ({ on }) =>
  on ? (
    <RiCheckLine size={18} className="text-ink" aria-label="Yes" />
  ) : (
    <RiSubtractLine size={18} className="text-ink-muted" aria-label="No" />
  );

export const Members: React.FC = () => (
  <DocSection id="members">
    <Prose>
      <p>
        Apps belong to the account that created them. The owner can share an app with other people
        so they can help run it without sharing a login. Shared apps appear in the member&apos;s app
        list but do not count against their app limit.
      </p>
    </Prose>

    <DocHeading id="members-share" />
    <Prose>
      <p>
        Open the app&apos;s Members tab, enter the email of someone who already has a Vibe Message
        account and choose <em>moderator</em> or <em>viewer</em>. They get an email when SMTP is set
        up, and again when their role changes. The owner can change a role or remove a member at any
        time; removal takes effect on their next request.
      </p>
    </Prose>
    <SimpleTable
      caption="Sharing errors"
      headers={['Error code', 'When']}
      codeColumn={0}
      rows={[
        [
          'user.not-found',
          'No account uses that email. Invitations to new people are not supported.',
        ],
        ['app.member-already-owner', 'The email belongs to the owner.'],
        [
          'app.member-already-exists',
          'That person is already a member. Change their role instead.',
        ],
        ['app.member-not-found', 'Changing or removing someone who is not a member.'],
        ['app.permission-denied', 'Someone other than the owner (or a super admin) tried it.'],
      ]}
    />

    <DocHeading id="members-roles" />
    <Table framed aria-label="Role permissions">
      <THead>
        <TR>
          <TH>Action</TH>
          <TH className="text-center">Owner</TH>
          <TH className="text-center">Moderator</TH>
          <TH className="text-center">Viewer</TH>
        </TR>
      </THead>
      <TBody>
        {PERMISSIONS.map((p) => (
          <TR key={p.action}>
            <TD className="min-w-[14rem] text-sm text-ink-soft">{p.action}</TD>
            {p.access.map((on, i) => (
              <TD key={i}>
                <span className="flex justify-center">
                  <Mark on={on} />
                </span>
              </TD>
            ))}
          </TR>
        ))}
      </TBody>
    </Table>
    <Prose>
      <ul>
        <li>
          Super admins can do everything on every app, including apps they are not a member of.
        </li>
        <li>
          Changing an app&apos;s retention also needs a permission on the acting account (see{' '}
          <DocLink to="limits-retention">retention</DocLink>), so a moderator with that permission
          can change it and an owner without it cannot.
        </li>
        <li>Roles only apply to the dashboard. The SDK and the REST API work with the keys.</li>
      </ul>
    </Prose>
    <Callout tone="signal" title="Members can read the keys">
      Every member, viewers included, can see the app&apos;s public and secret keys, so a viewer can
      still send notifications from a script. Share apps only with people you would trust with the
      secret key, and rotate it when someone leaves.
    </Callout>
  </DocSection>
);

export const CronJobs: React.FC = () => (
  <DocSection id="cron-jobs">
    <Prose>
      <p>
        Cron jobs call an HTTP endpoint on a schedule: a nightly clean-up route, a cache warm-up, a
        health ping. They belong to your account rather than to an app; find them under Cron jobs in
        the dashboard. They run in the worker, like notifications.
      </p>
    </Prose>

    <DocHeading id="cron-create" />
    <OptionTable
      label="Setting"
      plainNames
      showDefault
      hideType
      caption="Cron job settings"
      rows={[
        { name: 'Title', required: true, children: 'Shown in the list and in failure alerts.' },
        {
          name: 'URL',
          required: true,
          children: (
            <>
              Must start with <M>http://</M> or <M>https://</M>; otherwise{' '}
              <M>cron-job.invalid-url</M>.
            </>
          ),
        },
        {
          name: 'Method',
          def: 'GET',
          children: (
            <>
              <M>GET</M>, <M>POST</M>, <M>PUT</M>, <M>PATCH</M> or <M>DELETE</M>.
            </>
          ),
        },
        {
          name: 'Headers',
          children:
            'Sent as given. Put a token in a header (for example Authorization) so only your job can call the route.',
        },
        {
          name: 'Body',
          children: (
            <>
              Sent only with <M>POST</M>, <M>PUT</M> and <M>PATCH</M>. Without a Content-Type
              header, <M>application/json</M> is added.
            </>
          ),
        },
        { name: 'Schedule', required: true, children: 'A cron expression, see below.' },
        {
          name: 'Time zone',
          def: 'UTC',
          children: 'Stored with the job; see the known issue below.',
        },
        {
          name: 'Timeout',
          def: '30 s',
          children: 'Per attempt. Values outside 5 to 120 seconds are moved to the nearest limit.',
        },
        {
          name: 'Retries',
          def: '0',
          children: 'Extra attempts after a failed one, 0 to 3. Clamped like the timeout.',
        },
        {
          name: 'Enabled',
          def: 'On',
          children: 'Off pauses the schedule but keeps settings and logs.',
        },
        {
          name: 'Notify on failure',
          def: 'On',
          children: 'Sends you a push notification when a run fails.',
        },
      ]}
    />
    <Prose>
      <p>
        The hosted service allows 10 cron jobs per account (<code>cron-job.limit-reached</code>{' '}
        after that) unless a super admin changes the limit. Self-hosted installs have no limit.
      </p>
    </Prose>

    <DocHeading id="cron-schedule" />
    <Prose>
      <p>
        Use five fields (minute, hour, day of month, month, day of week) or six with seconds first.
        The gateway only checks the number of fields; an expression the scheduler cannot parse is
        saved but never runs, so check the job&apos;s logs after its first expected run.
      </p>
    </Prose>
    <CodeBlock
      samples={{
        label: 'Cron expressions',
        language: 'cron',
        code: `*/5 * * * *      every 5 minutes
0 * * * *        every hour, on the hour
30 2 * * *       every day at 02:30
0 9 * * 1-5      weekdays at 09:00
0 0 1 * *        on the first of every month at midnight
*/30 * * * * *   every 30 seconds (six fields)`,
      }}
    />
    <Callout tone="signal" title="Known issue: the time zone is not applied">
      The time zone is saved with the job but not passed to the scheduler, so every expression runs
      in the worker&apos;s time zone, which is UTC on the hosted service and in the Docker images.
      Write schedules in UTC for now: 09:00 in Berlin in winter is <M>0 8 * * *</M>.
    </Callout>

    <DocHeading id="cron-execution" />
    <Prose>
      <ol>
        <li>
          The worker sends the request with <code>User-Agent: VibeMessage-CronBot/1.0</code> and{' '}
          <code>Accept: */*</code>, plus your headers (yours win on a clash).
        </li>
        <li>
          A response with a 2xx or 3xx status is a success. Redirects are followed first, so the
          final status counts.
        </li>
        <li>
          On a 4xx or 5xx answer the next attempt starts at once; after a timeout or network error
          it waits 1 second. Only the last attempt is logged.
        </li>
        <li>
          Up to five jobs run at the same time per worker. Each scheduled tick runs once across all
          workers.
        </li>
      </ol>
      <p>
        <strong>Run now</strong> queues one run straight away, even when the job is paused, without
        changing its schedule. Pausing removes the schedule; turning it back on adds it again.
      </p>
    </Prose>

    <DocHeading id="cron-runs" />
    <SimpleTable
      caption="Run log fields"
      headers={['Field', 'Meaning']}
      rows={[
        ['Status', 'Success or failure.'],
        ['Status code', 'The HTTP status, or 0 when no response arrived.'],
        ['Duration', 'Milliseconds taken by the last attempt.'],
        ['Response headers', 'All headers of the last response.'],
        [
          'Response body',
          <>
            The first 2,048 characters, followed by <M>... [truncated]</M> when longer.
          </>,
        ],
        [
          'Error',
          <>
            For timeouts, for example <M>Request timed out after 30s</M>; otherwise the network
            error.
          </>,
        ],
        ['Manual', 'Whether the run came from Run now.'],
      ]}
    />
    <Prose>
      <p>
        The logs view shows the latest 50 runs (the API allows up to 100). Logs are kept until the
        job is deleted. The job row also shows the last run time, status, duration and the number of
        failures in a row.
      </p>
    </Prose>

    <DocHeading id="cron-alerts" />
    <Prose>
      <p>
        When a run fails and <em>notify on failure</em> is on, the worker sends a push through the
        built-in dashboard app to every browser you registered there. It arrives as &ldquo;Cron Job
        Alert: &lt;title&gt;&rdquo; with the method, URL, status or error and the duration. Allow
        notifications when the dashboard asks, or you will not see these.
      </p>
      <p>
        Every failed run alerts, so a job that runs every minute against a broken endpoint alerts
        every minute. Pause it while you fix the endpoint.
      </p>
    </Prose>
  </DocSection>
);

export const Limits: React.FC = () => (
  <DocSection id="limits">
    <DocHeading id="limits-account" />
    <SimpleTable
      caption="Account limits"
      headers={['Limit', 'Hosted default', 'Self-hosted']}
      rows={[
        ['Apps you own', '5', 'No limit'],
        ['Cron jobs', '10', 'No limit'],
        ['Devices per app', 'No limit', 'No limit'],
        ['Notifications', 'No limit (subject to rate limits)', 'No limit'],
        ['Members per app', 'No limit', 'No limit'],
      ]}
    />
    <Prose>
      <p>A super admin can change the app and cron-job limits of any account, or remove them.</p>
    </Prose>

    <DocHeading id="limits-retention" />
    <Prose>
      <p>
        Every night at 00:00 (worker time, usually UTC), notifications created longer ago than the
        app&apos;s retention period are deleted together with their delivery logs. The installation
        default is <strong>14 days</strong>, set by a super admin in System settings (at least 1
        day).
      </p>
      <ul>
        <li>
          An app can have its own period. The dashboard offers 1, 2, 7, 14 or 30 days, or the
          default. Changing it requires the retention permission, which a super admin grants per
          account; otherwise <code>app.permission-denied</code>.
        </li>
        <li>
          Age counts from when the notification was created, not when it was sent, so a notification
          scheduled further ahead than the retention period is deleted before its time.
        </li>
        <li>Devices, drip campaigns and cron-job logs are not affected.</li>
      </ul>
    </Prose>

    <DocHeading id="limits-rate" />
    <Prose>
      <p>
        Every route except <code>/health</code> accepts <strong>100 requests per 60 seconds</strong>{' '}
        from one IP address by default, counted in Redis so all gateway instances share it. Past
        that it answers <code>429</code> with <code>common.too-many-requests</code>. Self-hosted
        installs set this with <code>THROTTLE_LIMIT</code> and <code>THROTTLE_TTL</code>.
      </p>
      <ul>
        <li>
          Browsers register from their own addresses, so device calls rarely hit the limit. Your
          backend sends from one address, so it is the one to watch.
        </li>
        <li>
          Send one notification with many ids in <code>externalUsers</code> instead of one request
          per user.
        </li>
        <li>
          Behind a proxy, the gateway trusts one hop of <code>X-Forwarded-For</code> to find the
          client address.
        </li>
      </ul>
    </Prose>

    <DocHeading id="limits-size" />
    <SimpleTable
      caption="Size limits"
      headers={['What', 'Limit', 'What happens']}
      rows={[
        [
          'Request body',
          '100 KB of JSON',
          <>
            <M>413</M>, <M>common.payload-too-large</M>. Encryption adds about a third, so keep the
            plaintext under about 70 KB.
          </>,
        ],
        [
          'One push message',
          'About 4 KB after encryption',
          <>
            Push services refuse larger messages, logged as <M>FAILED</M>. Keep title, body, URLs
            and <M>data</M> together well under 3 KB.
          </>,
        ],
        ['Cron response body stored', '2,048 characters', 'The rest is cut off in the log.'],
      ]}
    />
    <Prose>
      <p>
        See <DocLink to="payload-limits">payload limits</DocLink> for what each browser shows.
      </p>
    </Prose>
  </DocSection>
);
