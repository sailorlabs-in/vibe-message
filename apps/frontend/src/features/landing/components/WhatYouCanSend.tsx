import React from 'react';
import { RiFocus3Line, RiCalendarScheduleLine, RiEyeOffLine } from '@remixicon/react';
import { NotificationCard } from '@/components/ui';
import { DripSweep } from './DripSweep';
import { MaskedHeading } from './MaskedHeading';

const OPTIONS = [
  {
    icon: RiFocus3Line,
    title: 'Send to your own user ids',
    text: 'Every active device registered to those users gets it: their laptop, their phone, the second browser at work. Leave the list out to reach every device of the app.',
    snippet: "externalUsers: ['user_42', 'user_77']",
  },
  {
    icon: RiEyeOffLine,
    title: 'Silent data pushes',
    text: 'No banner and no sound. Your page receives the data in onSilentMessage and can refresh a cart, a feed or a cache in the background.',
    snippet: 'server.silentNotification({ data })',
  },
  {
    icon: RiCalendarScheduleLine,
    title: 'Scheduled sends',
    text: "Pass an exact time and the push waits until then. Upcoming sends are listed in the app's Scheduled tab.",
    snippet: "scheduledAt: '2027-01-04T09:00:00Z'",
  },
];

export const WhatYouCanSend: React.FC = () => (
  <section aria-labelledby="send-heading" className="border-t border-line bg-surface">
    <div className="mx-auto max-w-page px-4 py-20 sm:px-6 sm:py-28">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
        <div>
          <MaskedHeading
            id="send-heading"
            className="font-display text-4xl font-normal !tracking-[0.01em] text-ink sm:text-5xl"
          >
            Reach one person, everyone, or each user at their own 9 am
          </MaskedHeading>
          <p data-reveal className="mt-4 max-w-prose text-base text-ink-soft">
            The same call covers the common cases. Pick who gets it, whether they see it, and when
            it goes out.
          </p>
        </div>
        <ul className="divide-y divide-line border-y border-line">
          {OPTIONS.map(({ icon: Icon, title, text, snippet }) => (
            <li
              key={title}
              data-reveal
              className="grid gap-x-4 gap-y-2 py-6 sm:grid-cols-[1.5rem_minmax(0,1fr)]"
            >
              <Icon size={20} className="mt-0.5 text-primary" aria-hidden />
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-ink">{title}</h3>
                <p className="mt-1 text-sm text-ink-soft">{text}</p>
                <p className="mt-3">
                  <code className="inline-block max-w-full overflow-x-auto whitespace-nowrap rounded-control bg-raised px-2 py-1 font-mono text-xs text-ink">
                    {snippet}
                  </code>
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-20 grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
        <div>
          <h3 data-reveal className="text-2xl font-extrabold text-ink">
            Drip campaigns that wait for morning
          </h3>
          <p data-reveal className="mt-3 max-w-prose text-base text-ink-soft">
            Build a sequence in the dashboard: each step has a delay in days, a local send time and
            a message. Every device gets the step when its own timezone reaches that time, counted
            from the day it registered, and never gets the same step twice.
          </p>
          <div data-reveal className="mt-6 max-w-sm">
            <p className="mb-2 text-xs font-semibold text-ink-muted">
              Step 2, three days after registering
            </p>
            <NotificationCard
              appName="Northwind Academy"
              title="Lesson 3 is ready"
              body="It takes ten minutes. Pick up where you left off."
              icon="solar:cup-first-bold"
              time="09:00"
            />
          </div>
        </div>
        <div data-reveal className="min-w-0">
          <DripSweep />
        </div>
      </div>
    </div>
  </section>
);
