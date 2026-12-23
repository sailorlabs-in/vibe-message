import React from 'react';
import { cn } from '@/utils/cn';

/**
 * Tone is semantic, never decorative:
 * - ok: delivered, sent, active, approved
 * - signal: pending, scheduled, in flight, warning
 * - bad: failed, banned, expired, error
 * - primary: roles and plan labels (owner, super admin, enterprise)
 * - neutral: everything else
 */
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
  /** Shows a leading status dot. */
  dot?: boolean;
  /** Pulses the dot (only for live, in-flight states). */
  live?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({
  tone = 'neutral',
  dot,
  live,
  className,
  children,
}) => (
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

/** Maps backend statuses to a badge. Covers notification logs, users and apps. */
export const statusTone = (status?: string | null): Tone => {
  switch ((status || '').toUpperCase()) {
    case 'DELIVERED':
    case 'SENT':
    case 'APPROVED':
    case 'ACTIVE':
    case 'SUCCESS':
    case 'COMPLETED':
      return 'ok';
    case 'PENDING':
    case 'SCHEDULED':
    case 'QUEUED':
    case 'PAUSED':
    case 'WARNING':
      return 'signal';
    case 'FAILED':
    case 'BANNED':
    case 'ERROR':
    case 'INACTIVE':
    case 'EXPIRED':
      return 'bad';
    default:
      return 'neutral';
  }
};

export const StatusBadge: React.FC<{
  status?: string | null;
  label?: React.ReactNode;
  className?: string;
}> = ({ status, label, className }) => {
  const tone = statusTone(status);
  const text = label ?? (status ? status.charAt(0) + status.slice(1).toLowerCase() : 'Unknown');
  return (
    <Badge
      tone={tone}
      dot
      live={tone === 'signal' && (status || '').toUpperCase() === 'PENDING'}
      className={className}
    >
      {text}
    </Badge>
  );
};
