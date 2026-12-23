import React, { useRef } from 'react';
import { Badge, type Tone } from '@/components/ui';
import { gsap, motion, useGSAP } from '@/lib/gsap';
import { MaskedHeading } from './MaskedHeading';

interface LogRow {
  user: string;
  device: string;
  status: 'Delivered' | 'Sent' | 'Failed';
  note: string;
}

const LOG: LogRow[] = [
  { user: 'user_42', device: 'Chrome on macOS', status: 'Delivered', note: 'Shown at 09:00:02' },
  { user: 'user_42', device: 'Safari on iOS', status: 'Delivered', note: 'Shown at 09:00:03' },
  { user: 'user_42', device: 'Firefox on Windows', status: 'Sent', note: 'Waiting for the device' },
  {
    user: 'user_17',
    device: 'Edge on Windows',
    status: 'Failed',
    note: '410 Gone, device deactivated',
  },
];

const TONE: Record<LogRow['status'], Tone> = { Delivered: 'ok', Sent: 'signal', Failed: 'bad' };

const LIFECYCLE: Array<{ status: string; tone: Tone; text: string }> = [
  { status: 'Pending', tone: 'neutral', text: 'The send is stored and queued for each device.' },
  { status: 'Sent', tone: 'signal', text: "The browser's push service accepted it." },
  { status: 'Delivered', tone: 'ok', text: 'Your service worker showed it and reported back.' },
  {
    status: 'Failed',
    tone: 'bad',
    text: 'The push service refused it. Expired subscriptions are switched off for you.',
  },
];

const EXTRAS = [
  {
    title: 'Encrypted payloads',
    text: 'SDK requests carry an AES-encrypted payload, and stored notification bodies are encrypted at rest.',
  },
  {
    title: 'Members and roles',
    text: 'Share an app by email with a moderator, who can send, or a viewer, who can only look.',
  },
  {
    title: 'HTTP cron jobs',
    text: "Call any URL on a cron schedule with retries, read each run's response and get a push when one fails.",
  },
  {
    title: 'History with retention',
    text: 'Every send keeps its per-device log, and old notifications are cleaned up after the retention period.',
  },
];

/** When (seconds after the log enters) each row reaches Sent and its final state. */
const ROW_TIMES: Array<{ sent?: number; final: number }> = [
  { sent: 0.45, final: 1.25 },
  { sent: 0.6, final: 1.7 },
  { final: 0.75 },
  { final: 1.05 },
];

export const DeliveryReceipts: React.FC = () => {
  const log = useRef<HTMLDivElement>(null);
  const count = useRef<HTMLSpanElement>(null);

  // When the log scrolls in, every row starts at Pending and ticks through Sent to its
  // final state, and the delivered counter climbs. Final markup is the settled log.
  useGSAP(
    () => {
      if (motion.reduced()) {
        return;
      }
      const q = gsap.utils.selector(log);
      const counter = { n: 0 };
      const render = () => {
        if (count.current) {
          count.current.textContent = String(Math.round(counter.n));
        }
      };
      gsap.set(q('[data-state="sent"], [data-state="final"], [data-note]'), { opacity: 0 });
      gsap.set(q('[data-state="pending"]'), { opacity: 1 });
      render();

      const tl = gsap.timeline({
        defaults: { duration: 0.22, ease: 'power2.out' },
        scrollTrigger: {
          trigger: log.current,
          start: 'top 72%',
          toggleActions: 'play play none none',
        },
      });
      q('[data-row]').forEach((row, i) => {
        const { sent, final } = ROW_TIMES[i];
        const r = gsap.utils.selector(row);
        if (sent !== undefined) {
          tl.to(r('[data-state="pending"]'), { opacity: 0 }, sent)
            .fromTo(
              r('[data-state="sent"]'),
              { opacity: 0, scale: 0.85 },
              { opacity: 1, scale: 1, ease: 'back.out(2.4)' },
              sent
            )
            .to(r('[data-state="sent"]'), { opacity: 0 }, final);
        } else {
          tl.to(r('[data-state="pending"]'), { opacity: 0 }, final);
        }
        tl.fromTo(
          r('[data-state="final"]'),
          { opacity: 0, scale: 0.85 },
          { opacity: 1, scale: 1, ease: 'back.out(2.4)' },
          final
        ).to(r('[data-note]'), { opacity: 1, duration: 0.3 }, final);
      });
      tl.to(counter, { n: 1, duration: 0.01, onUpdate: render }, ROW_TIMES[0].final).to(
        counter,
        { n: 2, duration: 0.01, onUpdate: render },
        ROW_TIMES[1].final
      );
    },
    { scope: log }
  );

  return (
    <section aria-labelledby="receipts-heading" className="border-t border-line">
      <div className="mx-auto max-w-page px-4 py-20 sm:px-6 sm:py-28">
        <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-20">
          <div ref={log} className="order-2 min-w-0 lg:order-1">
            <div
              data-reveal
              className="overflow-hidden rounded-panel border border-line bg-surface"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">Order #4821 shipped</p>
                  <p className="text-2xs text-ink-muted">Sent to 4 devices of 2 users</p>
                </div>
                <span className="text-xs tabular text-ink-soft">
                  <span ref={count}>2</span> of 4 delivered
                </span>
              </div>
              <ul className="divide-y divide-line">
                {LOG.map((row) => (
                  <li
                    key={row.device}
                    data-row
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[6rem_minmax(0,1fr)_auto]"
                  >
                    <span className="hidden font-mono text-xs text-ink-soft sm:block">
                      {row.user}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-ink">
                        {row.device}
                      </span>
                      <span className="block truncate text-2xs text-ink-muted">
                        <span className="font-mono sm:hidden">{row.user} </span>
                        <span data-note>{row.note}</span>
                      </span>
                    </span>
                    <span className="grid justify-items-end [&>*]:col-start-1 [&>*]:row-start-1">
                      <span data-state="pending" className="opacity-0" aria-hidden>
                        <Badge tone="neutral" dot>
                          Pending
                        </Badge>
                      </span>
                      {row.status !== 'Sent' && row.status !== 'Failed' && (
                        <span data-state="sent" className="opacity-0" aria-hidden>
                          <Badge tone="signal" dot>
                            Sent
                          </Badge>
                        </span>
                      )}
                      <span data-state="final">
                        <Badge tone={TONE[row.status]} dot>
                          {row.status}
                        </Badge>
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="order-1 lg:order-2">
            <MaskedHeading
              id="receipts-heading"
              className="font-display text-4xl font-normal tracking-[-0.01em] text-ink sm:text-5xl"
            >
              Know which devices actually got it
            </MaskedHeading>
            <p data-reveal className="mt-4 max-w-prose text-base text-ink-soft">
              Every send gets a log row per device. The service worker reports back when it shows
              the notification, so delivered means delivered, not just handed to a push service.
            </p>
            <ol className="mt-8 space-y-4">
              {LIFECYCLE.map((s) => (
                <li
                  key={s.status}
                  data-reveal
                  className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-3"
                >
                  <Badge tone={s.tone} dot className="justify-self-start">
                    {s.status}
                  </Badge>
                  <span className="pt-0.5 text-sm text-ink-soft">{s.text}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="mt-20 border-t border-line pt-10">
          <h3 data-reveal className="text-lg font-bold text-ink">
            Also in the dashboard
          </h3>
          <dl className="mt-6 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {EXTRAS.map((e) => (
              <div key={e.title} data-reveal>
                <dt className="text-base font-semibold text-ink">{e.title}</dt>
                <dd className="mt-1.5 text-sm text-ink-soft">{e.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
};
