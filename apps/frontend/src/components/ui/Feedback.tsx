import React from 'react';
import {
  RiErrorWarningLine,
  RiInformationLine,
  RiCheckboxCircleLine,
  RiAlertLine,
} from '@remixicon/react';
import { cn } from '@/utils/cn';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: React.ReactNode;
  /** Say what to do next, not how the user should feel. */
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

/** An empty list is an invitation to act. */
export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className,
}) => (
  <div
    className={cn(
      'flex flex-col items-start gap-3 px-5 py-12 sm:items-center sm:text-center',
      className
    )}
  >
    {icon && (
      <div className="flex h-11 w-11 items-center justify-center rounded-panel bg-raised text-ink-soft">
        {icon}
      </div>
    )}
    <div>
      <h3 className="text-base font-bold text-ink">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-ink-muted">{description}</p>}
    </div>
    {action && <div className="mt-1">{action}</div>}
  </div>
);

export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div aria-hidden className={cn('animate-pulse rounded-control bg-raised', className)} />
);

/** Placeholder rows for a table or list while it loads. */
export const SkeletonRows: React.FC<{ rows?: number; className?: string }> = ({
  rows = 5,
  className,
}) => (
  <div className={cn('divide-y divide-line', className)} aria-busy="true" aria-label="Loading">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex items-center gap-4 px-4 py-4">
        <Skeleton className="h-8 w-8 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-1/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
        <Skeleton className="h-6 w-16 rounded-full" />
      </div>
    ))}
  </div>
);

type CalloutTone = 'info' | 'ok' | 'signal' | 'bad';
const calloutStyles: Record<CalloutTone, { box: string; icon: React.ReactNode }> = {
  info: {
    box: 'border-primary/25 bg-primary-soft/60 text-ink',
    icon: <RiInformationLine size={18} className="text-primary" />,
  },
  ok: {
    box: 'border-ok/25 bg-ok-soft text-ink',
    icon: <RiCheckboxCircleLine size={18} className="text-ok" />,
  },
  signal: {
    box: 'border-signal/40 bg-signal-soft text-ink',
    icon: <RiAlertLine size={18} className="text-signal-ink" />,
  },
  bad: {
    box: 'border-bad/30 bg-bad-soft text-ink',
    icon: <RiErrorWarningLine size={18} className="text-bad" />,
  },
};

/** Inline message inside a page or form: errors, warnings, one-time notices. */
export const Callout: React.FC<{
  tone?: CalloutTone;
  title?: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}> = ({ tone = 'info', title, children, action, className }) => (
  <div
    role={tone === 'bad' ? 'alert' : undefined}
    className={cn(
      'flex gap-3 rounded-panel border px-4 py-3 text-sm',
      calloutStyles[tone].box,
      className
    )}
  >
    <span className="mt-0.5 shrink-0">{calloutStyles[tone].icon}</span>
    <div className="min-w-0 flex-1">
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={cn('text-ink-soft', title && 'mt-0.5')}>{children}</div>}
    </div>
    {action && <div className="shrink-0 self-center">{action}</div>}
  </div>
);

export const Avatar: React.FC<{
  name?: string | null;
  email?: string | null;
  size?: number;
  className?: string;
}> = ({ name, email, size = 32, className }) => {
  const source = (name || email || '?').trim();
  const initials = source
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('');
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.36) }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-ink font-bold text-canvas',
        className
      )}
    >
      {initials || '?'}
    </span>
  );
};

export const Kbd: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <kbd className="rounded border border-line-strong bg-surface px-1.5 py-0.5 font-mono text-2xs text-ink-soft">
    {children}
  </kbd>
);
