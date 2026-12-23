import React, { useRef } from 'react';
import { gsap, motion, useGSAP } from '@/lib/gsap';

const MAX_X = 10;
const MAX_Y = 7;

/**
 * Pulls its child a few pixels towards the pointer and springs back on leave.
 * Only on fine pointers (mouse, trackpad) with motion allowed; otherwise it renders inert.
 */
export const Magnetic: React.FC<{ children: React.ReactNode; strength?: number }> = ({
  children,
  strength = 0.28,
}) => {
  const ref = useRef<HTMLSpanElement>(null);

  useGSAP(
    (_ctx, contextSafe) => {
      const el = ref.current;
      if (
        !el ||
        !contextSafe ||
        motion.reduced() ||
        !window.matchMedia('(pointer: fine)').matches
      ) {
        return;
      }
      const xTo = gsap.quickTo(el, 'x', { duration: 0.45, ease: 'power3.out' });
      const yTo = gsap.quickTo(el, 'y', { duration: 0.45, ease: 'power3.out' });
      const clampX = gsap.utils.clamp(-MAX_X, MAX_X);
      const clampY = gsap.utils.clamp(-MAX_Y, MAX_Y);

      const onMove = contextSafe((e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        xTo(clampX((e.clientX - (r.left + r.width / 2)) * strength));
        yTo(clampY((e.clientY - (r.top + r.height / 2)) * strength));
      });
      const onLeave = contextSafe(() => {
        xTo(0);
        yTo(0);
      });

      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerleave', onLeave);
      return () => {
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerleave', onLeave);
      };
    },
    { scope: ref }
  );

  return (
    <span ref={ref} className="inline-flex">
      {children}
    </span>
  );
};
