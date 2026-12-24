import React, { useRef } from 'react';
import { gsap, useGSAP, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';

/** Real pipeline steps, cycled in the status line while waiting. */
const STEPS = [
  'Resolving your session',
  'Signing with VAPID',
  'Encrypting the payload',
  'Queuing delivery jobs',
  'Waking service workers',
  'Collecting delivery receipts',
];

// Wires from the bubble to the three devices (viewBox 0 0 240 120).
const WIRES = [
  'M62 54 C 112 54, 128 24, 184 24',
  'M62 60 C 112 60, 128 60, 184 60',
  'M62 66 C 112 66, 128 96, 184 96',
];

export interface DispatchLoaderProps {
  /** What is loading, read by screen readers and shown as the first status. */
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const widths = { sm: 168, md: 240, lg: 320 };

/**
 * The app's loading state: a live "dispatch" scene. The bubble launches its paper plane,
 * packets race along three wires to a laptop, a phone and a watch, each device flashes a
 * delivery tick, the wires stream, an orbit ring spins and a status line cycles through
 * the real pipeline with an elapsed-time readout. Reduced motion renders a still frame.
 */
export const DispatchLoader: React.FC<DispatchLoaderProps> = ({
  label = 'Loading',
  size = 'md',
  className,
}) => {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (motion.reduced()) {
        return;
      }
      const q = gsap.utils.selector(root);

      // Wires stream (marching dashes) forever.
      gsap.to(q('[data-wire]'), { strokeDashoffset: -24, duration: 0.9, ease: 'none', repeat: -1 });

      // Orbit ring around the bubble.
      gsap.to(q('[data-orbit]'), {
        rotation: 360,
        svgOrigin: '36 58',
        duration: 2.4,
        ease: 'none',
        repeat: -1,
      });

      // Signal waves breathe, the badge pulses.
      gsap.fromTo(
        q('[data-wave]'),
        { opacity: 0.15 },
        { opacity: 1, duration: 0.5, stagger: 0.18, yoyo: true, repeat: -1, ease: 'sine.inOut' }
      );
      gsap.to(q('[data-badge]'), {
        scale: 1.25,
        svgOrigin: '56.1 35.6',
        duration: 0.45,
        yoyo: true,
        repeat: -1,
        ease: 'sine.inOut',
      });

      // Packet loop: the plane kicks, three packets fly their wires, devices tick on arrival.
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.15 });
      tl.to(q('[data-plane]'), {
        x: 3,
        y: -3,
        rotation: -8,
        svgOrigin: '36 58',
        duration: 0.16,
        ease: 'power2.out',
      }).to(q('[data-plane]'), { x: 0, y: 0, rotation: 0, duration: 0.3, ease: 'back.out(3)' });
      WIRES.forEach((_, i) => {
        const packet = q(`[data-packet="${i}"]`);
        const device = q(`[data-device="${i}"]`);
        const tick = q(`[data-tick="${i}"]`);
        const wire = root.current?.querySelector<SVGPathElement>(`[data-wire="${i}"]`) ?? undefined;
        const at = 0.12 + i * 0.16;
        tl.fromTo(
          packet,
          { opacity: 1 },
          {
            motionPath: {
              path: wire,
              align: wire,
              alignOrigin: [0.5, 0.5],
            },
            duration: 0.9,
            ease: 'power2.inOut',
          },
          at
        )
          .to(packet, { opacity: 0, duration: 0.12 }, at + 0.86)
          .fromTo(
            device,
            { scale: 1 },
            { scale: 1.18, svgOrigin: deviceOrigins[i], duration: 0.14, yoyo: true, repeat: 1 },
            at + 0.86
          )
          .fromTo(
            tick,
            { opacity: 0, scale: 0.4 },
            {
              opacity: 1,
              scale: 1,
              svgOrigin: tickOrigins[i],
              duration: 0.22,
              ease: 'back.out(3)',
            },
            at + 0.9
          )
          .to(tick, { opacity: 0, duration: 0.25 }, at + 1.5);
      });

      // Status line: slide-swap through the pipeline steps.
      const status = q('[data-status]')[0] as HTMLElement | undefined;
      let step = 0;
      const swap = gsap.timeline({ repeat: -1, repeatDelay: 0.9 });
      swap
        .to(status ?? {}, { yPercent: -100, opacity: 0, duration: 0.2, ease: 'power2.in' })
        .add(() => {
          step = (step + 1) % STEPS.length;
          if (status) {
            status.textContent = STEPS[step];
          }
        })
        .fromTo(
          status ?? {},
          { yPercent: 100, opacity: 0 },
          { yPercent: 0, opacity: 1, duration: 0.28, ease: 'power3.out' }
        );

      // Elapsed-time readout driven by the GSAP ticker.
      const clock = q('[data-clock]')[0] as HTMLElement | undefined;
      const start = performance.now();
      const tick = () => {
        if (clock) {
          clock.textContent = `t+${((performance.now() - start) / 1000).toFixed(2)}s`;
        }
      };
      gsap.ticker.add(tick);
      return () => gsap.ticker.remove(tick);
    },
    { scope: root }
  );

  return (
    <div
      ref={root}
      role="status"
      aria-live="polite"
      aria-label={label}
      className={cn('flex flex-col items-center gap-3 text-ink-muted', className)}
    >
      <svg
        width={widths[size]}
        viewBox="0 0 240 120"
        aria-hidden
        className="block max-w-full overflow-visible"
      >
        {/* wires */}
        {WIRES.map((d, i) => (
          <g key={d}>
            <path
              d={d}
              fill="none"
              strokeWidth="1.25"
              className="stroke-[rgb(var(--c-line-strong))]"
            />
            <path
              data-wire={i}
              d={d}
              fill="none"
              strokeWidth="1.25"
              strokeDasharray="2 10"
              strokeLinecap="round"
              className="stroke-[rgb(var(--c-primary)/0.7)]"
            />
          </g>
        ))}

        {/* orbit ring */}
        <circle
          cx="36"
          cy="58"
          r="27"
          fill="none"
          strokeWidth="1"
          className="stroke-[rgb(var(--c-line))]"
        />
        <circle
          data-orbit
          cx="36"
          cy="58"
          r="27"
          fill="none"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="22 148"
          className="stroke-[rgb(var(--c-signal))]"
        />

        {/* logo bubble (same drawing as LogoMark, scaled) */}
        <g transform="translate(14 36) scale(1.4)">
          <path
            data-wave
            d="M5.2 11.2a7.4 7.4 0 0 0 0 8.6"
            fill="none"
            strokeWidth="1.9"
            strokeLinecap="round"
            className="stroke-[rgb(var(--c-ok))]"
          />
          <path
            data-wave
            d="M2.2 8.9a11.4 11.4 0 0 0 0 13.2"
            fill="none"
            strokeWidth="1.9"
            strokeLinecap="round"
            className="stroke-[rgb(var(--c-ok)/0.55)]"
          />
          <path
            d="M14 6.5h9a6 6 0 0 1 6 6v4.6a6 6 0 0 1-6 6h-7.3l-4.5 4.1c-.55.5-1.4.1-1.4-.64V22.7A6 6 0 0 1 8 17.1v-4.6a6 6 0 0 1 6-6Z"
            className="fill-[rgb(var(--c-brand))]"
          />
        </g>
        <g data-plane>
          <g transform="translate(14 36) scale(1.4)">
            <path d="M24.8 9.2 12.2 14.1l4.9 1.9z" fill="#fff" />
            <path d="M24.8 9.2 17.1 16l1.6 4.9z" fill="#fff" fillOpacity="0.72" />
            <path d="M17.1 16v3.6l1.6-1.5z" fill="#fff" fillOpacity="0.5" />
          </g>
        </g>
        <circle
          data-badge
          cx="56.1"
          cy="35.6"
          r="5.4"
          strokeWidth="2"
          className="fill-[rgb(var(--c-signal))] stroke-[rgb(var(--c-canvas))]"
        />

        {/* devices: laptop, phone, watch */}
        <g data-device="0">
          <rect
            x="188"
            y="16"
            width="26"
            height="16"
            rx="2.5"
            strokeWidth="1.5"
            className="fill-[rgb(var(--c-surface))] stroke-[rgb(var(--c-ink-soft))]"
          />
          <path
            d="M184 34h34"
            strokeWidth="2"
            strokeLinecap="round"
            className="stroke-[rgb(var(--c-ink-soft))]"
          />
        </g>
        <g data-device="1">
          <rect
            x="194"
            y="48"
            width="14"
            height="24"
            rx="3.5"
            strokeWidth="1.5"
            className="fill-[rgb(var(--c-surface))] stroke-[rgb(var(--c-ink-soft))]"
          />
          <path
            d="M199 51h4"
            strokeWidth="1.5"
            strokeLinecap="round"
            className="stroke-[rgb(var(--c-ink-soft))]"
          />
        </g>
        <g data-device="2">
          <rect
            x="194"
            y="88"
            width="14"
            height="16"
            rx="4"
            strokeWidth="1.5"
            className="fill-[rgb(var(--c-surface))] stroke-[rgb(var(--c-ink-soft))]"
          />
          <path
            d="M198 86v2M204 86v2M198 104v2M204 104v2"
            strokeWidth="1.5"
            strokeLinecap="round"
            className="stroke-[rgb(var(--c-ink-soft))]"
          />
        </g>

        {/* delivery ticks */}
        {[
          [226, 24],
          [220, 60],
          [220, 96],
        ].map(([cx, cy], i) => (
          <g key={i} data-tick={i} opacity="0">
            <circle cx={cx} cy={cy} r="6.5" className="fill-[rgb(var(--c-ok))]" />
            <path
              d={`M${cx - 3} ${cy}l2 2 4-4.2`}
              fill="none"
              stroke="#fff"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        ))}

        {/* packets (start at the bubble edge) */}
        {[54, 60, 66].map((y, i) => (
          <circle
            key={i}
            data-packet={i}
            cx="62"
            cy={y}
            r="3.2"
            opacity="0"
            className="fill-[rgb(var(--c-signal))]"
          />
        ))}
      </svg>

      {size !== 'sm' && (
        <div className="flex items-center gap-3 text-xs">
          <span className="relative block h-5 overflow-hidden">
            <span data-status className="block font-medium text-ink-soft">
              {label}
            </span>
          </span>
          <span data-clock className="tabular font-mono text-2xs text-ink-muted" aria-hidden>
            t+0.00s
          </span>
        </div>
      )}
    </div>
  );
};

const deviceOrigins = ['201 24', '201 60', '201 96'];
const tickOrigins = ['226 24', '220 60', '220 96'];
