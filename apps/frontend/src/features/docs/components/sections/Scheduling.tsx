import React from 'react';
import { Callout, CodeBlock, NotificationCard } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  M,
  Prose,
  SimpleTable,
} from '@/features/docs/components/DocBlocks';

const SCHEDULE_SAMPLE = `// Tomorrow at 09:00 in the user's time zone, computed on your server
import { DateTime } from 'luxon';

const sendAt = DateTime.now()
  .setZone(user.timeZone) // e.g. 'Europe/Berlin'
  .plus({ days: 1 })
  .set({ hour: 9, minute: 0, second: 0, millisecond: 0 });

const { notificationId } = await vibe.notification({
  notificationData: { title: 'Your weekly summary is ready' },
  externalUsers: [user.id],
  scheduledAt: sendAt.toUTC().toISO(), // '2026-03-02T08:00:00.000Z'
});

// keep notificationId if you may want to cancel it from the dashboard`;

export const Scheduling: React.FC = () => (
  <DocSection id="scheduling">
    <Prose>
      <p>
        Any notification can be sent later. Pass <code>scheduledAt</code> from the server SDK or the
        REST API, or pick a date and time in the dashboard&apos;s Send tab. Scheduled notifications
        are listed in the app&apos;s Scheduled tab until their time comes, then move to History.
      </p>
    </Prose>

    <DocHeading id="scheduling-how" />
    <Prose>
      <p>
        <code>scheduledAt</code> is an absolute moment. Send an ISO 8601 string with a{' '}
        <code>Z</code> or an offset (<code>2026-03-02T08:00:00Z</code>,{' '}
        <code>2026-03-02T09:00:00+01:00</code>). A string without an offset is read in the
        gateway&apos;s time zone, which is rarely what you want. The gateway stores it and then
        decides how it will go out:
      </p>
    </Prose>
    <SimpleTable
      caption="How scheduled notifications are queued"
      headers={['scheduledAt is', 'What happens', 'Response message']}
      rows={[
        [
          'Missing',
          'Queued for delivery at once.',
          <M key="m">Notification queued for delivery in background</M>,
        ],
        [
          'Up to 24 hours ahead',
          'Added to the push queue as a delayed job and sent at that second.',
          <M key="m">Notification queued for delivery in background</M>,
        ],
        [
          'More than 24 hours ahead',
          'Stored. The per-minute scheduler queues it in the minute it falls due.',
          <M key="m">Notification sent to 0 device(s), 0 failed</M>,
        ],
        [
          'Now or in the past',
          'Stored and queued by the per-minute scheduler within a minute. Times more than 24 hours in the past are never sent.',
          <M key="m">Notification sent to 0 device(s), 0 failed</M>,
        ],
      ]}
    />
    <Prose>
      <p>
        A <M>scheduledAt</M> that is not a valid date is rejected with a 400{' '}
        <M>common.validation-error</M>. The dashboard composer lets you choose your browser&apos;s
        time zone or UTC and refuses times in the past.
      </p>
    </Prose>

    <DocHeading id="scheduling-issue" />
    <Prose>
      <p>
        A scheduled notification can be picked up two ways: by its delayed job (when it was created
        less than 24 hours ahead) and by the per-minute scheduler. Each one is sent once:
      </p>
      <ul>
        <li>
          the scheduler claims a due notification in one atomic update, so two workers never queue
          it twice, and the delayed job skips a notification the scheduler has already claimed;
        </li>
        <li>
          if no worker was running at its time, the scheduler sends it within a minute of a worker
          starting again, as long as its time is less than 24 hours in the past;
        </li>
        <li>
          when a delivery job is retried, devices that already have a Sent or Delivered log are
          skipped;
        </li>
        <li>
          retention cleanup never deletes a scheduled notification that has not been sent yet.
        </li>
      </ul>
    </Prose>

    <DocHeading id="scheduling-examples" />
    <CodeBlock samples={{ label: 'schedule.ts', language: 'ts', code: SCHEDULE_SAMPLE }} />
    <SimpleTable
      caption="Scheduling examples"
      headers={['Request made at', 'scheduledAt', 'Result']}
      rows={[
        [
          'Mon 10:00 UTC',
          <M key="s">Mon 18:30Z</M>,
          'Delayed job, delivered Mon 18:30:00 UTC to the devices active at that moment.',
        ],
        [
          'Mon 10:00 UTC',
          <M key="s">Tue 09:59Z</M>,
          'Within 24 hours: delayed job, delivered Tue 09:59 UTC.',
        ],
        [
          'Mon 10:00 UTC',
          <M key="s">Tue 10:01Z</M>,
          'More than 24 hours: stored, then sent by the per-minute scheduler at Tue 10:01 UTC.',
        ],
        [
          'Mon 10:00 UTC',
          <M key="s">Mon 09:00Z</M>,
          'In the past (less than 24 hours): sent by the per-minute scheduler within a minute.',
        ],
      ]}
    />
    <Prose>
      <p>
        Devices and targets are resolved when the notification is sent, not when it is scheduled. A
        user who registers a browser in between gets it on that browser too; a device that expired
        in between does not.
      </p>
    </Prose>

    <DocHeading id="scheduling-cancel" />
    <Prose>
      <p>
        Open the app&apos;s Scheduled tab and delete the notification, or call{' '}
        <code>DELETE /apps/:appId/notifications/:id</code> with a signed-in dashboard session. The
        row is removed; when its delayed job fires, it finds nothing and does nothing. Viewers
        cannot cancel. There is no way to edit a scheduled notification: cancel it and schedule a
        new one.
      </p>
      <p>
        The Scheduled tab lists up to 100 notifications whose time is still in the future, soonest
        first.
      </p>
    </Prose>
  </DocSection>
);

export const Drip: React.FC = () => (
  <DocSection id="drip">
    <Prose>
      <p>
        A drip campaign sends a series of notifications to each new device over its first days: a
        welcome on day 0, a tip on day 2, a reminder on day 7. Each app has one campaign, edited in
        the Drip tab. Steps go out at a local time in each device&apos;s own time zone, so nobody is
        woken at 3 am.
      </p>
    </Prose>

    <DocHeading id="drip-steps" />
    <SimpleTable
      caption="Drip step fields"
      headers={['Field', 'Rules', 'Meaning']}
      rows={[
        [
          'Day',
          'Whole number, 0 or more',
          'Days after the device registered before this step may go out.',
        ],
        [
          'Local send time',
          <>
            <M>HH:MM</M>, 24-hour
          </>,
          "The time on the device's clock, in the time zone it reported when it registered.",
        ],
        ['Title', 'Required', 'Notification title.'],
        ['Body', 'Optional', 'Notification text.'],
      ]}
    />
    <Prose>
      <p>
        Steps carry a title and body only: no icon, image, link or data. The service worker uses{' '}
        <code>/icon.png</code> and opens <code>/</code> on click. The campaign switch turns all
        steps on or off.
      </p>
    </Prose>
    <NotificationCard
      appName="Your app"
      title="Welcome aboard"
      body="Day 0 at 10:00 local time. Here is how to get started."
      time="now"
    />

    <DocHeading id="drip-timing" />
    <Prose>
      <p>
        Every minute, the worker checks each step of every active campaign. A device gets a step
        when all of these hold:
      </p>
      <ol>
        <li>The device is active.</li>
        <li>
          Its anchor date (the moment it first registered) plus the step&apos;s days is in the past.
          Registering an existing device again does not move the anchor; a new browser gets its own
          anchor.
        </li>
        <li>
          The device&apos;s local time is within the step&apos;s minute: from <code>09:00:00</code>{' '}
          to <code>09:00:59</code> for a 09:00 step.
        </li>
        <li>The step was never sent to this device.</li>
      </ol>
      <p>
        So the day count is a minimum: a step goes out at the first occurrence of its local time
        after the anchor plus its days. If no worker runs during that minute, the step waits for the
        same minute the next day. The time zone is the IANA name the browser reported (
        <code>Intl.DateTimeFormat().resolvedOptions().timeZone</code>), or UTC; the old{' '}
        <code>Asia/Calcutta</code> name is treated as <code>Asia/Kolkata</code>.
      </p>
    </Prose>

    <DocHeading id="drip-example" />
    <Prose>
      <p>
        A campaign with three steps: day 0 at 10:00, day 1 at 09:00 and day 3 at 18:00. A browser in
        Berlin registers on Monday at 11:30 local time.
      </p>
    </Prose>
    <SimpleTable
      caption="Drip example"
      headers={['Step', 'Earliest moment', 'Sent']}
      rows={[
        [
          'Day 0, 10:00',
          'Mon 11:30',
          'Tue 10:00. Monday 10:00 had already passed when it registered.',
        ],
        ['Day 1, 09:00', 'Tue 11:30', 'Wed 09:00. Tuesday 09:00 is before the earliest moment.'],
        ['Day 3, 18:00', 'Thu 11:30', 'Thu 18:00.'],
      ]}
    />
    <Prose>
      <p>
        A browser in New York that registers at the same instant (Monday 05:30 local) gets step one
        on Monday at 10:00 New York time, step two on Tuesday at 09:00 and step three on Thursday at
        18:00. Each send is an ordinary notification: it appears in History with its own logs.
      </p>
    </Prose>

    <DocHeading id="drip-dedupe" />
    <Prose>
      <p>
        A sent log per step and device stops a step from going twice to the same device. Keep these
        behaviours in mind:
      </p>
    </Prose>
    <Callout tone="signal" title="Editing a running campaign">
      Saving stores the step list again, and each device keeps its sent history by step number. A
      step that already went to a device is not sent again, even if you change its text; a step you
      add at the end goes out once each device is due for it. If you reorder steps, the step now at
      a sent position counts as sent.
    </Callout>
    <Prose>
      <p>
        Turning the campaign off keeps it: the Drip tab shows it switched off, and turning it back
        on and saving resumes it where each device left off. <M>DELETE /apps/:id/drip-campaign</M>{' '}
        switches it off the same way.
      </p>
      <p>
        A step goes only to the devices that are due for it. A user&apos;s other browsers get it
        when they are due themselves, based on their own registration date and time zone.
      </p>
      <p>
        Every device must report a valid IANA time zone; registration rejects an unknown name with a
        400 (see <DocLink to="api-register">register a device</DocLink>).
      </p>
    </Prose>
  </DocSection>
);
