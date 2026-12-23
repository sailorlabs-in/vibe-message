import React, { useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { gsap, useGSAP, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';

/**
 * Wraps a layout's <Outlet />. On every pathname change (not hash or query changes) the
 * new screen's direct children rise in with a short stagger: page header first, then
 * panels. Reduced motion: no animation.
 */
export const RouteTransition: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => {
  const root = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();

  useGSAP(
    () => {
      if (!root.current || motion.reduced()) {
        return;
      }
      // Screens render one wrapper element; animate its children (or the wrapper itself).
      const first = root.current.firstElementChild as HTMLElement | null;
      const targets =
        first && first.children.length > 1 ? Array.from(first.children) : [root.current];
      gsap.fromTo(
        targets.slice(0, 8),
        { opacity: 0, y: 14 },
        {
          opacity: 1,
          y: 0,
          duration: 0.42,
          stagger: 0.06,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }
      );
    },
    { dependencies: [pathname], scope: root, revertOnUpdate: false }
  );

  return (
    <div ref={root} className={cn('min-w-0', className)}>
      {children}
    </div>
  );
};

/**
 * Staggers `selector` children of `ref` in when `ready` first becomes true (data loaded).
 * Use for lists and grids that appear after a fetch. Runs once per mount.
 */
export function useStaggerIn(
  ref: React.RefObject<HTMLElement>,
  selector: string,
  ready: boolean,
  options: { y?: number; stagger?: number } = {}
) {
  const played = useRef(false);
  useGSAP(
    () => {
      if (!ready || played.current || !ref.current) {
        return;
      }
      played.current = true;
      if (motion.reduced()) {
        return;
      }
      const items = ref.current.querySelectorAll(selector);
      if (!items.length) {
        return;
      }
      gsap.fromTo(
        items,
        { opacity: 0, y: options.y ?? 8 },
        {
          opacity: 1,
          y: 0,
          duration: 0.36,
          stagger: Math.min(options.stagger ?? 0.035, 0.6 / items.length),
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );
    },
    { dependencies: [ready], scope: ref }
  );
}
