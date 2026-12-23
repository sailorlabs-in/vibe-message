import React, { useRef, useState } from 'react';
import { Button, type ButtonProps } from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';

interface SaveButtonProps extends ButtonProps {
  /** Bump (e.g. `Date.now()`) after a successful save to play the confirmation. */
  savedAt: number | null;
  /** Text shown next to the check. */
  savedLabel?: string;
}

/**
 * A submit button that answers a successful save: the label slides out, the button
 * morphs into a green "Saved" state with a check that draws itself on, then settles
 * back. Reduced motion: the saved state shows briefly without movement.
 */
export const SaveButton: React.FC<SaveButtonProps> = ({
  savedAt,
  savedLabel = 'Saved',
  className,
  children,
  ...rest
}) => {
  const ref = useRef<HTMLButtonElement>(null);
  const [celebrating, setCelebrating] = useState(false);

  const { contextSafe } = useGSAP(
    () => {
      if (!savedAt || !ref.current) {
        return;
      }
      const q = gsap.utils.selector(ref);
      const label = q('[data-save-label]');
      const overlay = q('[data-save-overlay]');
      const check = q('[data-save-check]');
      const done = contextSafe(() => setCelebrating(false));
      setCelebrating(true);

      if (motion.reduced()) {
        gsap
          .timeline({ onComplete: done })
          .set(overlay, { autoAlpha: 1 })
          .set(check, { strokeDashoffset: 0 })
          .set(overlay, { autoAlpha: 0 }, 1.4);
        return;
      }

      gsap
        .timeline({ onComplete: done })
        .to(label, { yPercent: -70, opacity: 0, duration: DUR.exit, ease: EASE.in })
        .fromTo(
          overlay,
          { autoAlpha: 0, scale: 0.86 },
          { autoAlpha: 1, scale: 1, duration: DUR.enter, ease: EASE.spring },
          '<0.04'
        )
        .fromTo(
          check,
          { strokeDashoffset: 1 },
          { strokeDashoffset: 0, duration: 0.32, ease: EASE.out },
          '-=0.12'
        )
        .to(overlay, { autoAlpha: 0, scale: 0.96, duration: DUR.exit, ease: EASE.in }, '+=1.1')
        .fromTo(
          label,
          { yPercent: 70, opacity: 0 },
          { yPercent: 0, opacity: 1, duration: DUR.enter, ease: EASE.out },
          '<0.06'
        );
    },
    { dependencies: [savedAt], scope: ref }
  );

  return (
    <Button
      ref={ref}
      // While the confirmation plays the form is clean (button disabled); keep it vivid.
      className={cn('relative overflow-hidden', celebrating && 'disabled:opacity-100', className)}
      {...rest}
    >
      <span data-save-label className="inline-flex items-center">
        {children}
      </span>
      <span
        data-save-overlay
        aria-hidden
        className="pointer-events-none invisible absolute inset-0 flex items-center justify-center gap-1.5 bg-ok text-white"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path
            data-save-check
            d="M3.5 8.4l2.9 2.9 6.1-6.6"
            pathLength={1}
            strokeDasharray="1"
            strokeDashoffset="1"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {savedLabel}
      </span>
    </Button>
  );
};
