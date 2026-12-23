import React from 'react';
import { cn } from '@/utils/cn';

export interface HandNoteProps {
  children: React.ReactNode;
  /** Which way the drawn arrow points from the note. */
  arrow?: 'left' | 'up-left' | 'down-left' | 'none';
  /** soft and signal sit on light surfaces; onDark is for the rail band. */
  tone?: 'soft' | 'signal' | 'onDark';
  /** md fits beside a control; lg for open margins. */
  size?: 'md' | 'lg';
  className?: string;
}

/** Hand-drawn arrow paths in a 64x40 box, all starting at the note side (right). */
const ARROWS: Record<Exclude<HandNoteProps['arrow'], 'none' | undefined>, string> = {
  left: 'M60 22 C 44 14, 24 14, 6 21 M6 21 L 15 14 M6 21 L 16 27',
  'up-left': 'M60 34 C 46 30, 22 26, 8 8 M8 8 L 10 19 M8 8 L 19 10',
  'down-left': 'M60 6 C 46 10, 22 14, 8 32 M8 32 L 19 30 M8 32 L 10 21',
};

/**
 * A short handwritten margin note (Caveat), slightly rotated, with an optional arrow whose
 * stroke draws in when the page scrolls to it (see useLandingReveal: `data-hand-arrow`).
 * Decorative: aria-hidden, the content it annotates already says the same thing.
 */
export const HandNote: React.FC<HandNoteProps> = ({
  children,
  arrow = 'left',
  tone = 'soft',
  size = 'lg',
  className,
}) => (
  <span
    aria-hidden
    data-hand-note
    className={cn(
      'pointer-events-none inline-flex select-none items-center gap-1 font-hand font-semibold leading-none',
      size === 'lg' ? 'text-xl sm:text-2xl' : 'text-xl',
      { soft: 'text-ink-soft', signal: 'text-signal-ink', onDark: 'text-signal' }[tone],
      className
    )}
  >
    {arrow !== 'none' && (
      <svg viewBox="0 0 64 40" className="h-7 w-11 shrink-0 overflow-visible" fill="none">
        <path
          data-hand-arrow
          d={ARROWS[arrow]}
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )}
    <span className="-rotate-3 whitespace-nowrap">{children}</span>
  </span>
);
