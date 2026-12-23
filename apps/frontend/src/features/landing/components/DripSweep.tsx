import React, { useRef } from 'react';
import { RiCheckLine, RiTimeLine } from '@remixicon/react';
import { gsap, motion, useGSAP } from '@/lib/gsap';

/** The axis runs 24 hours from this UTC hour, so every city's 09:00 falls inside it. */
const AXIS_START_UTC = 18;

/** 09:00 local in early January, expressed as UTC hours. */
const CITIES = [
  { name: 'Auckland', offset: 'UTC+13', utc: 20 },
  { name: 'Tokyo', offset: 'UTC+9', utc: 0 },
  { name: 'Bengaluru', offset: 'UTC+5:30', utc: 3.5 },
  { name: 'Berlin', offset: 'UTC+1', utc: 8 },
  { name: 'New York', offset: 'UTC−5', utc: 14 },
  { name: 'San Francisco', offset: 'UTC−8', utc: 17 },
].map((c) => ({ ...c, at: (c.utc - AXIS_START_UTC + 24) % 24 }));

const pad = (n: number) => String(n).padStart(2, '0');
const formatUtc = (hoursFromStart: number) => {
  const total = Math.round((AXIS_START_UTC + hoursFromStart) * 60) % (24 * 60);
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
};

/**
 * The landing page's one scrubbed scene: scrolling moves the clock through a UTC day and
 * the same drip step goes out city by city as each one reaches 09:00. Default markup is
 * the finished state (everything sent), which is what reduced motion shows.
 */
export const DripSweep: React.FC = () => {
  const root = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      if (motion.reduced()) {
        return;
      }
      const q = gsap.utils.selector(root);
      const tl: gsap.core.Timeline = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: root.current,
          start: 'top 75%',
          end: 'bottom 35%',
          scrub: 0.6,
        },
        onUpdate() {
          if (clock.current) {
            clock.current.textContent = formatUtc(tl.progress() * 24);
          }
        },
      });

      tl.fromTo(q('[data-head]'), { xPercent: 0, opacity: 1 }, { xPercent: 100, duration: 24 }, 0);
      CITIES.forEach((city, i) => {
        tl.fromTo(
          q(`[data-row="${i}"] [data-wait]`),
          { opacity: 1 },
          { opacity: 0, duration: 0.5 },
          city.at
        )
          .fromTo(
            q(`[data-row="${i}"] [data-sent]`),
            { opacity: 0 },
            { opacity: 1, duration: 0.5 },
            city.at
          )
          .fromTo(
            q(`[data-row="${i}"] [data-dot]`),
            { scale: 0 },
            { scale: 1, duration: 0.6, ease: 'back.out(2)' },
            city.at
          );
      });
      if (clock.current) {
        clock.current.textContent = formatUtc(0);
      }
    },
    { scope: root }
  );

  return (
    <div ref={root} className="rounded-panel border border-line bg-canvas">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <p className="text-sm font-semibold text-ink">Step 2 goes out at 09:00 device time</p>
        <p className="inline-flex items-center gap-1.5 text-sm text-ink-soft" aria-hidden>
          <RiTimeLine size={16} className="text-ink-muted" />
          <span ref={clock} className="tabular font-semibold text-ink">
            {formatUtc(24)}
          </span>
          UTC
        </p>
      </div>

      <div className="px-4 pb-2 pt-3 sm:px-5">
        <div
          aria-hidden
          className="grid grid-cols-[5.5rem_minmax(0,1fr)_5.25rem] gap-3 text-2xs text-ink-muted sm:grid-cols-[9rem_minmax(0,1fr)_6.5rem]"
        >
          <span />
          <span className="flex justify-between tabular">
            <span>{formatUtc(0)}</span>
            <span className="hidden sm:inline">{formatUtc(12)}</span>
            <span>{formatUtc(24)}</span>
          </span>
          <span />
        </div>
        <ul className="mt-1 divide-y divide-line">
          {CITIES.map((city, i) => (
            <li
              key={city.name}
              data-row={i}
              className="grid grid-cols-[5.5rem_minmax(0,1fr)_5.25rem] items-stretch gap-3 sm:grid-cols-[9rem_minmax(0,1fr)_6.5rem]"
            >
              <div className="min-w-0 py-2.5">
                <p className="truncate text-sm font-semibold text-ink">{city.name}</p>
                <p className="text-2xs tabular text-ink-muted">{city.offset}</p>
              </div>

              <div className="relative" aria-hidden>
                <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
                <span
                  className="absolute top-1/2 -ml-1.5 -mt-1.5 h-3 w-3"
                  style={{ left: `${(city.at / 24) * 100}%` }}
                >
                  <span className="absolute inset-0 rounded-full border-2 border-signal bg-surface" />
                  <span data-dot className="absolute inset-0 rounded-full bg-ok" />
                </span>
                {/* The playhead layer is as wide as the track and slides by xPercent, so it is
                    wrapped in a clip box 1px wider than the track on each side: the 2px line
                    stays fully visible at 0% and 100% without the layer widening the page. */}
                <span className="absolute -inset-x-px inset-y-0 overflow-hidden">
                  <span data-head className="absolute inset-y-0 left-px right-px opacity-0">
                    <span className="absolute inset-y-0 left-0 w-0.5 -translate-x-1/2 bg-primary" />
                  </span>
                </span>
              </div>

              <div className="grid items-center [&>*]:col-start-1 [&>*]:row-start-1">
                <span
                  data-wait
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-signal-ink opacity-0"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-signal" />
                  Waiting
                </span>
                <span
                  data-sent
                  className="inline-flex items-center gap-1 text-xs font-semibold text-ok"
                >
                  <RiCheckLine size={14} />
                  Sent
                  <span className="sr-only"> at 09:00 in {city.name}</span>
                </span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
