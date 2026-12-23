import React, { useRef } from 'react';
import { gsap, useGSAP, motion } from '@/lib/gsap';

/**
 * Animates a number from 0 to `value` once, the first time it mounts with data.
 * Later changes snap without animating, so it never distracts during normal use.
 */
export const CountUp: React.FC<{
  value: number;
  className?: string;
  format?: (n: number) => string;
}> = ({ value, className, format = (n) => Math.round(n).toLocaleString() }) => {
  const el = useRef<HTMLSpanElement>(null);
  const played = useRef(false);

  useGSAP(
    () => {
      if (!el.current) {
        return;
      }
      if (played.current || motion.reduced() || value === 0) {
        el.current.textContent = format(value);
        played.current = played.current || value !== 0;
        return;
      }
      played.current = true;
      const obj = { n: 0 };
      gsap.to(obj, {
        n: value,
        duration: 0.9,
        ease: 'power2.out',
        onUpdate: () => {
          if (el.current) {
            el.current.textContent = format(obj.n);
          }
        },
      });
    },
    { dependencies: [value] }
  );

  return (
    <span ref={el} className={className ? `tabular ${className}` : 'tabular'}>
      {format(value)}
    </span>
  );
};
