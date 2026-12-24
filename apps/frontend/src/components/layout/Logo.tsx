import React from 'react';
import { cn } from '@/utils/cn';

/**
 * Brand mark, redrawn flat from the original logo: a speech bubble carrying a paper
 * plane, signal waves on the left and the unread badge on the top right.
 * The bubble uses `--c-brand` (a deeper shade of the primary), so self-hosted installs turn it
 * teal automatically. Same drawing as `public/logo.svg` and the email logo PNGs.
 * `tone="light"` is for dark backgrounds (the app rail): only the badge ring changes.
 */
export const LogoMark: React.FC<{ size?: number; tone?: 'auto' | 'light'; className?: string }> = ({
  size = 30,
  tone = 'auto',
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="-1.25 -2.6 34 34"
    aria-hidden
    className={cn('shrink-0', className)}
  >
    {/* signal waves */}
    <path
      d="M5.2 11.2a7.4 7.4 0 0 0 0 8.6"
      fill="none"
      strokeWidth="1.9"
      strokeLinecap="round"
      className="stroke-[rgb(var(--c-ok))]"
    />
    <path
      d="M2.2 8.9a11.4 11.4 0 0 0 0 13.2"
      fill="none"
      strokeWidth="1.9"
      strokeLinecap="round"
      className="stroke-[rgb(var(--c-ok)/0.55)]"
    />
    {/* bubble with tail */}
    <path
      d="M14 6.5h9a6 6 0 0 1 6 6v4.6a6 6 0 0 1-6 6h-7.3l-4.5 4.1c-.55.5-1.4.1-1.4-.64V22.7A6 6 0 0 1 8 17.1v-4.6a6 6 0 0 1 6-6Z"
      className="fill-[rgb(var(--c-brand))]"
    />
    {/* paper plane */}
    {/* paper plane: left wing, shaded right wing, keel */}
    <path d="M24.8 9.2 12.2 14.1l4.9 1.9z" fill="#fff" />
    <path d="M24.8 9.2 17.1 16l1.6 4.9z" fill="#fff" fillOpacity="0.72" />
    <path d="M17.1 16v3.6l1.6-1.5z" fill="#fff" fillOpacity="0.5" />
    {/* unread badge */}
    <circle
      cx="27.4"
      cy="6.4"
      r="4.1"
      strokeWidth="1.8"
      className={cn(
        'fill-[rgb(var(--c-signal))]',
        tone === 'light' ? 'stroke-[rgb(var(--c-rail))]' : 'stroke-[rgb(var(--c-canvas))]'
      )}
    />
  </svg>
);

/**
 * Mark + name. A `suffix` (the "Self-hosted" badge in the app rail) sits on its own line
 * under the name, so the name never wraps.
 */
export const Logo: React.FC<{
  tone?: 'auto' | 'light';
  className?: string;
  suffix?: React.ReactNode;
}> = ({ tone = 'auto', className, suffix }) => {
  const name = (
    <span
      className={cn(
        'whitespace-nowrap text-[1.0625rem] font-bold leading-tight tracking-[-0.02em]',
        tone === 'light' ? 'text-rail-fg' : 'text-ink'
      )}
    >
      Vibe Message
    </span>
  );
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark tone={tone} />
      {suffix ? (
        <span className="flex flex-col items-start gap-1">
          {name}
          {suffix}
        </span>
      ) : (
        name
      )}
    </span>
  );
};
