import React, { useRef } from 'react';
import { gsap, motion, useGSAP } from '@/lib/gsap';

/**
 * A 2px signal-coloured bar pinned to the top of the viewport that fills as the page
 * scrolls. Hidden (scaleX 0) under reduced motion.
 */
export const ScrollProgress: React.FC = () => {
  const bar = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    if (motion.reduced() || !bar.current) {
      return;
    }
    gsap.fromTo(
      bar.current,
      { scaleX: 0 },
      {
        scaleX: 1,
        ease: 'none',
        scrollTrigger: { start: 0, end: 'max', scrub: 0.25 },
      }
    );
  });

  return (
    <div
      ref={bar}
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2px] origin-left scale-x-0 bg-signal"
    />
  );
};
