import type { ReactNode } from 'react';
import { cn } from '@/app/_lib/cn';
import { explainError } from '@/app/_lib/explain-error';
import type { StepKey } from '@/app/_lib/types';
import { IconAlert, IconInfo } from './icons';

export interface CalloutProps {
  tone?: 'info' | 'signal' | 'bad';
  title: ReactNode;
  children?: ReactNode;
  className?: string;
}

const tones = {
  info: 'border-line bg-raised/60 text-ink-soft [&_svg]:text-primary',
  signal: 'border-signal/40 bg-signal-soft text-ink-soft [&_svg]:text-signal-ink',
  bad: 'border-bad/35 bg-bad-soft text-ink-soft [&_svg]:text-bad',
};

export function Callout({ tone = 'info', title, children, className }: CalloutProps) {
  return (
    <div
      role={tone === 'bad' ? 'alert' : undefined}
      className={cn('flex gap-3 rounded-panel border p-3.5 text-sm', tones[tone], className)}
    >
      <span className="mt-0.5 shrink-0">
        {tone === 'info' ? <IconInfo size={18} /> : <IconAlert size={18} />}
      </span>
      <div className="min-w-0">
        <p className="font-semibold text-ink">{title}</p>
        {children && <div className="mt-1 space-y-1.5">{children}</div>}
      </div>
    </div>
  );
}

/** An SDK or browser error with what it most likely means and how to fix it. */
export function ErrorCallout({ message, step }: { message: string; step: StepKey }) {
  const help = explainError(message, step);
  return (
    <Callout tone="bad" title={help.title} className="animate-rise">
      <p>{help.fix}</p>
      <p className="break-words font-mono text-2xs text-ink-muted">{message}</p>
    </Callout>
  );
}
