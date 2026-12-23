import { useRef } from 'react';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';

/**
 * Shakes an element once, sideways, to point at a failed submit. Returns the ref to put on
 * the element (usually the submit area) and `shake()` to call after the failure.
 * Does nothing when the user prefers reduced motion.
 */
export function useShake<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);
  const { contextSafe } = useGSAP({ scope: ref });

  const shake = contextSafe(() => {
    const el = ref.current;
    if (!el || motion.reduced()) {
      return;
    }
    gsap.killTweensOf(el);
    gsap.set(el, { x: 0 });
    gsap.to(el, {
      keyframes: [
        { x: -6, duration: 0.05 },
        { x: 5, duration: 0.07 },
        { x: -3, duration: 0.07 },
        { x: 0, duration: 0.09 },
      ],
      ease: EASE.out,
      clearProps: 'transform',
    });
  });

  return { ref, shake };
}

/**
 * Crossfades a container's content whenever `stateKey` changes (form → success, loading →
 * result). The first render is not animated: screens have no entrance motion.
 */
export function useSwapFade<T extends HTMLElement = HTMLDivElement>(stateKey: string) {
  const ref = useRef<T>(null);
  const first = useRef(true);

  useGSAP(
    () => {
      if (first.current) {
        first.current = false;
        return;
      }
      const el = ref.current;
      if (!el || motion.reduced()) {
        return;
      }
      gsap.fromTo(
        el,
        { autoAlpha: 0, y: 4 },
        { autoAlpha: 1, y: 0, duration: DUR.enter, ease: EASE.out, clearProps: 'transform' }
      );
    },
    { scope: ref, dependencies: [stateKey] }
  );

  return ref;
}
