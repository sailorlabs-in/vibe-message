import type { ReactNode } from 'react';
import { cn } from '@/app/_lib/cn';

/** Semantic only: signal = waiting or in flight, ok = done, bad = failed or blocked. */
export type Tone = 'neutral' | 'primary' | 'signal' | 'ok' | 'bad';

const tones: Record<Tone, string> = {
  neutral: 'bg-raised text-ink-soft',
  primary: 'bg-primary-soft text-primary',
  signal: 'bg-signal-soft text-signal-ink',
  ok: 'bg-ok-soft text-ok',
  bad: 'bg-bad-soft text-bad',
};

const dots: Record<Tone, string> = {
  neutral: 'bg-ink-muted',
  primary: 'bg-primary',
  signal: 'bg-signal',
  ok: 'bg-ok',
  bad: 'bg-bad',
};

export interface BadgeProps {
  tone?: Tone;
  dot?: boolean;
  /** Pulses the dot. Only for live, waiting states. */
  live?: boolean;
  className?: string;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', dot, live, className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-2xs font-semibold',
        tones[tone],
        className
      )}
    >
      {dot && (
        <span className="relative flex h-1.5 w-1.5">
          {live && (
            <span
              className={cn(
                'absolute inline-flex h-full w-full animate-ping rounded-full opacity-60',
                dots[tone]
              )}
            />
          )}
          <span className={cn('relative inline-flex h-1.5 w-1.5 rounded-full', dots[tone])} />
        </span>
      )}
      {children}
    </span>
  );
}
