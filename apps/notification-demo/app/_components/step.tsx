import type { ReactNode } from 'react';
import { cn } from '@/app/_lib/cn';
import { IconAlert, IconCheck } from './icons';

export type StepState = 'todo' | 'active' | 'done' | 'blocked';

const markerClass: Record<StepState, string> = {
  todo: 'border border-line-strong bg-surface text-ink-muted',
  active: 'bg-primary text-primary-fg ring-4 ring-primary/15',
  done: 'bg-ok text-white',
  blocked: 'bg-bad text-white',
};

const stateLabel: Record<StepState, string> = {
  todo: 'not started',
  active: 'in progress',
  done: 'done',
  blocked: 'needs attention',
};

export interface StepProps {
  number: number;
  id: string;
  title: string;
  description: ReactNode;
  state: StepState;
  /** Live status pill next to the title. */
  status?: ReactNode;
  /** Code sample for the SDK call this step makes. */
  code?: ReactNode;
  last?: boolean;
  children?: ReactNode;
}

/** One step of the flow: a numbered marker on a rail, then the controls and the code. */
export function Step({
  number,
  id,
  title,
  description,
  state,
  status,
  code,
  last,
  children,
}: StepProps) {
  return (
    <li
      aria-labelledby={`${id}-title`}
      className={cn(
        'reveal relative grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 sm:gap-x-5',
        !last && 'pb-14'
      )}
      style={{ '--i': number + 2 } as React.CSSProperties}
    >
      {!last && (
        <span
          aria-hidden
          className={cn(
            'absolute bottom-0 left-[1.125rem] top-11 w-px -translate-x-1/2 transition-colors duration-500',
            state === 'done' ? 'bg-ok/50' : 'bg-line-strong'
          )}
        />
      )}
      <span
        key={state}
        className={cn(
          'relative z-10 flex h-9 w-9 animate-pop items-center justify-center rounded-full text-sm font-bold tabular',
          markerClass[state]
        )}
      >
        {state === 'done' ? (
          <IconCheck size={17} strokeWidth={2.4} />
        ) : state === 'blocked' ? (
          <IconAlert size={16} strokeWidth={2.2} />
        ) : (
          number
        )}
        <span className="sr-only">
          Step {number}, {stateLabel[state]}
        </span>
      </span>

      <div className="min-w-0 pt-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h2 id={`${id}-title`} className="text-lg font-bold text-ink">
            {title}
          </h2>
          {status}
        </div>
        <div className="mt-1.5 max-w-2xl text-sm text-ink-soft">{description}</div>
        {children && <div className="mt-5 space-y-4">{children}</div>}
        {code && <div className="mt-5">{code}</div>}
      </div>
    </li>
  );
}
