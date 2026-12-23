import React from 'react';
import { cn } from '@/utils/cn';

export const Spinner: React.FC<{ size?: number; className?: string; label?: string }> = ({
  size = 16,
  className,
  label,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    role={label ? 'status' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
    className={cn('animate-spin', className)}
  >
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

/** Centered spinner for a whole region or route while data loads. */
export const LoadingBlock: React.FC<{ label?: string; className?: string }> = ({
  label = 'Loading',
  className,
}) => (
  <div
    className={cn(
      'flex min-h-[40vh] items-center justify-center gap-3 text-sm text-ink-muted',
      className
    )}
  >
    <Spinner size={18} label={label} />
    <span>{label}…</span>
  </div>
);
