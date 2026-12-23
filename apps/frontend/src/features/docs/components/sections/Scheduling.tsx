import React from 'react';
import { Callout, NotificationCard, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import { DocHeading, DocLink, DocSection, Prose } from '@/features/docs/components/DocBlocks';

export const Scheduling: React.FC = () => (
  <DocSection id="scheduling">
    <Prose>
      <p>
        Any notification can be sent later: pass <code>scheduledAt</code> from the{' '}
        <DocLink to="server-schedule">server SDK</DocLink>, or pick a date and time in the
        dashboard’s composer.
      </p>
    </Prose>

    <DocHeading id="scheduling-how" />
    <Table framed aria-label="Scheduling precision">
      <THead>
        <TR>
          <TH>scheduledAt is</TH>
          <TH>What happens</TH>
        </TR>
      </THead>
      <TBody>
        <TR>
          <TD className="align-top font-semibold">Within the next 24 hours</TD>
          <TD className="text-sm text-ink-soft">Queued with a delay and sent on the second.</TD>
        </TR>
        <TR>
          <TD className="align-top font-semibold">More than 24 hours ahead</TD>
          <TD className="text-sm text-ink-soft">
            Stored, then picked up by a scheduler that runs every minute, so it goes out within a
            minute of the time.
          </TD>
        </TR>
        <TR>
          <TD className="align-top font-semibold">In the past 24 hours</TD>
          <TD className="text-sm text-ink-soft">Sent at the next minute.</TD>
        </TR>
        <TR>
          <TD className="align-top font-semibold">Older than that</TD>
          <TD className="text-sm text-ink-soft">Never sent.</TD>
        </TR>
      </TBody>
    </Table>
    <Prose>
      <p>
        The time is absolute: everyone gets it at the same moment, whatever their time zone. To
        reach each person at a local time of day, use a <DocLink to="drip">drip campaign</DocLink>.
      </p>
    </Prose>

    <DocHeading id="scheduling-dashboard" />
    <Prose>
      <p>
        Upcoming notifications are listed in the app’s Scheduled tab, soonest first. Delete one
        there to cancel it. Once its time has passed it moves to History with its delivery logs.
        Viewers can see the list but can’t cancel.
      </p>
    </Prose>
  </DocSection>
);

const DRIP_EXAMPLE = [
  {
    day: 0,
    time: '09:00',
    title: 'Welcome to Acme',
    body: 'Three tips to get set up in five minutes.',
  },
  { day: 2, time: '18:30', title: 'Invite your team', body: 'Projects move faster with two.' },
  { day: 7, time: '10:00', title: 'Your first week', body: 'See what you shipped this week.' },
];

export const Drip: React.FC = () => (
  <DocSection id="drip">
    <Prose>
      <p>
        A drip campaign is a sequence of notifications that each device receives on its own
        schedule, counted from when it first registered. Use it for onboarding. Each app has one
        campaign, built in its Drip tab, and you can switch it on or off.
      </p>
    </Prose>

    <DocHeading id="drip-steps" />
    <Prose>
      <p>A step has a delay in days, a local send time, a title and a body. For example:</p>
    </Prose>
    <ol className="space-y-3">
      {DRIP_EXAMPLE.map((step) => (
        <li key={step.day} className="grid gap-3 sm:grid-cols-[7.5rem_1fr] sm:items-center">
          <div className="text-sm">
            <p className="font-semibold text-ink">
              Day <span className="tabular">{step.day}</span>
            </p>
            <p className="tabular font-mono text-xs text-ink-muted">{step.time} local</p>
          </div>
          <NotificationCard appName="Acme" title={step.title} body={step.body} time={step.time} />
        </li>
      ))}
    </ol>

    <DocHeading id="drip-timing" />
    <Prose>
      <p>A scheduler checks every minute. A step goes to a device when both are true:</p>
      <ul>
        <li>
          at least <em>delay</em> days have passed since the device first registered, and
        </li>
        <li>
          the clock in the device’s own time zone shows the step’s time (the time zone is recorded
          by <code>registerDevice</code>; UTC if unknown).
        </li>
      </ul>
      <p>
        So a day-0 step at 09:00 reaches someone who signs up at 08:30 the same morning, and someone
        who signs up at 10:00 the next morning. Each step is sent to a device once, and appears in
        History like any other notification.
      </p>
    </Prose>
    <Callout tone="signal" title="Saving starts the campaign over">
      Each save stores a new version of the campaign, and the record of which steps a device has
      already received belongs to the old version. Devices that are past a step’s day get that step
      again at its next send time, so plan edits to a live campaign carefully.
    </Callout>
  </DocSection>
);
