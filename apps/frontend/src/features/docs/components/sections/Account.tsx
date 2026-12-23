import React from 'react';
import { RiCheckLine, RiSubtractLine } from '@remixicon/react';
import { Callout, CodeBlock, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  OptionTable,
  Prose,
} from '@/features/docs/components/DocBlocks';

const mono = 'font-mono text-xs';

type Access = [owner: boolean, moderator: boolean, viewer: boolean];

const PERMISSIONS: Array<{ action: string; access: Access }> = [
  { action: 'See the app, its keys, devices and history', access: [true, true, true] },
  { action: 'Send and schedule notifications', access: [true, true, false] },
  { action: 'Edit name, description and active state', access: [true, true, false] },
  { action: 'Edit the drip campaign', access: [true, true, false] },
  { action: 'Delete or cancel notifications', access: [true, true, false] },
  { action: 'Rotate the secret key', access: [true, false, false] },
  { action: 'Share the app and manage members', access: [true, false, false] },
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
        so they can help run it without sharing a login.
      </p>
    </Prose>

    <DocHeading id="members-share" />
    <Prose>
      <p>
        Open the app’s Members tab, enter the email address of someone who already has a Vibe
        Message account, and choose a role. They get an email and the app appears in their list. The
        owner can change a member’s role or remove them at any time.
      </p>
    </Prose>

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
      <p>
        Changing an app’s history retention also needs a permission that an administrator grants to
        the account (see <DocLink to="limits-retention">history retention</DocLink>).
      </p>
    </Prose>
    <Callout tone="signal" title="Members can read the keys">
      Every member, viewers included, can see the app’s credentials. Share apps only with people you
      would trust with the secret key, and rotate it when someone leaves.
    </Callout>
  </DocSection>
);

export const CronJobs: React.FC = () => (
  <DocSection id="cron-jobs">
    <Prose>
      <p>
        Cron jobs call an HTTP endpoint on a schedule: a nightly cleanup route, a cache warm-up, a
        health ping. They belong to your account rather than to an app; find them under Cron jobs in
        the dashboard.
      </p>
    </Prose>

    <DocHeading id="cron-create" />
    <OptionTable
      label="Setting"
      plainNames
      hideType
      caption="Cron job settings"
      rows={[
        {
          name: 'URL and method',
          children: (
            <>
              Any HTTP or HTTPS URL, called with <code className={mono}>GET</code>,{' '}
              <code className={mono}>POST</code>, <code className={mono}>PUT</code>,{' '}
              <code className={mono}>PATCH</code> or <code className={mono}>DELETE</code>.
            </>
          ),
        },
        {
          name: 'Headers and body',
          children: 'Optional. Put an auth token in a header so only your jobs can call the route.',
        },
        {
          name: 'Schedule',
          children: 'A standard five-field cron expression and the time zone to read it in.',
        },
        { name: 'Timeout', children: '5 to 120 seconds. Default 30.' },
        { name: 'Retries', children: '0 to 3 extra attempts when a run fails. Default 0.' },
        {
          name: 'Notify on failure',
          children:
            'On by default. Sends you a push notification in the dashboard when a run fails.',
        },
      ]}
    />
    <CodeBlock
      samples={{
        label: 'Cron expressions',
        language: 'cron',
        code: `*/5 * * * *    every 5 minutes
0 * * * *      every hour, on the hour
30 2 * * *     every day at 02:30
0 9 * * 1      every Monday at 09:00
0 0 1 * *      on the first of every month at midnight`,
      }}
    />

    <DocHeading id="cron-runs" />
    <Prose>
      <p>
        A run succeeds when the endpoint answers with a 2xx or 3xx status within the timeout. Each
        run is logged with its status code, duration, response headers and the first 2 KB of the
        response body. Open a job’s logs from its row.
      </p>
      <p>
        <strong>Run now</strong> triggers a job immediately without changing its schedule. Pause a
        job to stop its runs while keeping its settings and logs.
      </p>
      <p>
        Failure alerts arrive as browser notifications from the dashboard itself, so allow
        notifications when the dashboard asks.
      </p>
    </Prose>
  </DocSection>
);

export const Limits: React.FC = () => (
  <DocSection id="limits">
    <DocHeading id="limits-account" />
    <Prose>
      <p>
        On the hosted service, a new account waits for an administrator’s approval. An approved
        account can create up to <strong>5 apps</strong> and <strong>10 cron jobs</strong> unless an
        administrator changes its limits. Sign in again after you are approved so the dashboard
        picks up your new status.
      </p>
      <p>Self-hosted installs approve sign-ups automatically and have no limits.</p>
    </Prose>

    <DocHeading id="limits-retention" />
    <Prose>
      <p>
        Every night at midnight (server time), notifications older than the app’s retention period
        are deleted together with their delivery logs. The default is <strong>14 days</strong>, set
        by the administrator. An app can have its own period, but changing it requires a permission
        the administrator grants to your account.
      </p>
      <p>Devices and drip campaigns are not affected by retention.</p>
    </Prose>

    <DocHeading id="limits-rate" />
    <Prose>
      <p>
        The API accepts 100 requests per minute from one address by default (on a self-hosted
        install, set <code>THROTTLE_LIMIT</code> and <code>THROTTLE_TTL</code>). Past that it
        answers <code>429</code> with the error code <code>common.too-many-requests</code>.
      </p>
      <p>
        To reach many people, send one notification with all their ids in <code>externalUsers</code>{' '}
        instead of one request per user.
      </p>
    </Prose>
  </DocSection>
);
