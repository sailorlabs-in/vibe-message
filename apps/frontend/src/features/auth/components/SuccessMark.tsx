import React, { useRef } from 'react';
import { gsap, useGSAP, EASE, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';

/**
 * Success badge for auth outcomes (email verified, reset link sent, account approved).
 * On mount the tile pops in, then the ring and the check draw themselves. Reduced motion:
 * shown in its final state.
 */
export const SuccessMark: React.FC<{ className?: string }> = ({ className }) => {
  const root = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      if (motion.reduced()) {
        return;
      }
      gsap
        .timeline({ defaults: { ease: EASE.out } })
        .fromTo(
          root.current,
          { scale: 0.6, opacity: 0 },
          {
            scale: 1,
            opacity: 1,
            duration: 0.38,
            ease: EASE.spring,
            clearProps: 'transform,opacity',
          }
        )
        .fromTo(
          '[data-ring]',
          { strokeDashoffset: 1 },
          { strokeDashoffset: 0, duration: 0.42 },
          0.08
        )
        .fromTo(
          '[data-check]',
          // Fade too, so the round cap does not show as a dot before the stroke starts.
          { strokeDashoffset: 1, opacity: 0 },
          { strokeDashoffset: 0, opacity: 1, duration: 0.3, ease: EASE.inOut },
          0.34
        );
    },
    { scope: root }
  );

  return (
    <span
      ref={root}
      aria-hidden
      data-motion-self
      className={cn(
        'mb-5 inline-flex h-12 w-12 items-center justify-center rounded-panel bg-ok-soft text-ok',
        className
      )}
    >
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
        <circle
          data-ring
          cx="12"
          cy="12"
          r="9.25"
          pathLength={1}
          strokeDasharray="1"
          stroke="currentColor"
          strokeOpacity="0.4"
          strokeWidth="1.75"
          transform="rotate(-90 12 12)"
        />
        <path
          data-check
          d="M7.75 12.25l2.9 2.9 5.6-6"
          pathLength={1}
          strokeDasharray="1"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
};
