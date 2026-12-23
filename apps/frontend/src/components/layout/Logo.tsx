import React from 'react';
import { cn } from '@/utils/cn';

/**
 * Brand mark: an ink tile with a "V" fold (a sent message) and the amber unread dot.
 * `tone="light"` is for dark backgrounds (the app rail, code panels).
 */
export const LogoMark: React.FC<{ size?: number; tone?: 'auto' | 'light'; className?: string }> = ({
  size = 28,
  tone = 'auto',
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    aria-hidden
    className={cn('shrink-0', className)}
  >
    <rect
      x="1"
      y="3"
      width="27"
      height="27"
      rx="7"
      className={tone === 'light' ? 'fill-[rgb(var(--c-rail-fg))]' : 'fill-[rgb(var(--c-ink))]'}
    />
    <path
      d="M7.5 11.5 14.5 23l7-11.5"
      fill="none"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={tone === 'light' ? 'stroke-[rgb(var(--c-rail))]' : 'stroke-[rgb(var(--c-canvas))]'}
    />
    <circle cx="26" cy="6" r="5" className="fill-[rgb(var(--c-signal))]" />
  </svg>
);

export const Logo: React.FC<{
  tone?: 'auto' | 'light';
  className?: string;
  suffix?: React.ReactNode;
}> = ({ tone = 'auto', className, suffix }) => (
  <span className={cn('inline-flex items-center gap-2.5', className)}>
    <LogoMark tone={tone} />
    <span
      className={cn(
        'text-[1.0625rem] font-extrabold tracking-[-0.02em]',
        tone === 'light' ? 'text-rail-fg' : 'text-ink'
      )}
    >
      Vibe Message
    </span>
    {suffix}
  </span>
);
