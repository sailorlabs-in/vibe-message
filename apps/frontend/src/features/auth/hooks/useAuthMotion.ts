import { useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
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

/** Sign in and sign up are siblings: moving between them slides the form sideways. */
const SIBLING_ORDER = ['/login', '/signup'];

/** Last auth screen that played its entrance (read once per mount to pick a direction). */
let previousAuthPath: string | null = null;

/** Horizontal entrance offset in px: 24 for login → signup, -24 for signup → login, else 0. */
function slideOffset(from: string | null, to: string): number {
  const a = from ? SIBLING_ORDER.indexOf(from) : -1;
  const b = SIBLING_ORDER.indexOf(to);
  if (a === -1 || b === -1 || a === b) {
    return 0;
  }
  return b > a ? 24 : -24;
}

/**
 * The pieces of an auth screen that stagger in: its direct children, with a `<form>`
 * expanded into its own children (callouts, each field, the submit area). Elements with
 * `data-motion-self` (e.g. `SuccessMark`) run their own entrance and are skipped.
 */
function staggerItems(root: HTMLElement): HTMLElement[] {
  const items: HTMLElement[] = [];
  Array.from(root.children).forEach((child) => {
    if (child instanceof HTMLFormElement) {
      items.push(...(Array.from(child.children) as HTMLElement[]));
    } else if (child instanceof HTMLElement) {
      items.push(child);
    }
  });
  return items.filter((el) => !el.hasAttribute('data-motion-self')).slice(0, 10);
}

/**
 * Entrance and state-swap motion for an auth screen. Put the returned ref on the screen's
 * root element.
 *
 * - On mount the screen crossfades in (sliding 24 px sideways when moving between sign in
 *   and sign up), then its header, fields and primary button stagger up.
 * - When `stateKey` changes (form → success, checking → result) the new content fades in
 *   and staggers again, shorter.
 *
 * Transforms and opacity only; inline styles are cleared afterwards. Reduced motion: none.
 */
export function useAuthEntrance<T extends HTMLElement = HTMLDivElement>(stateKey = 'default') {
  const ref = useRef<T>(null);
  const { pathname } = useLocation();
  // Read once per mount, before the effect below records this screen as the previous one.
  const [cameFrom] = useState(() => previousAuthPath);
  const played = useRef(false);

  useGSAP(
    () => {
      previousAuthPath = pathname;
      const root = ref.current;
      if (!root || motion.reduced()) {
        played.current = true;
        return;
      }
      const items = staggerItems(root);
      const tl = gsap.timeline({ defaults: { ease: EASE.out } });

      if (!played.current) {
        played.current = true;
        const dx = slideOffset(cameFrom, pathname);
        tl.fromTo(
          root,
          { autoAlpha: 0, x: dx },
          {
            autoAlpha: 1,
            x: 0,
            duration: dx ? 0.42 : 0.3,
            clearProps: 'transform,opacity,visibility',
          }
        ).fromTo(
          items,
          { opacity: 0, y: 12 },
          {
            opacity: 1,
            y: 0,
            duration: 0.4,
            stagger: Math.min(0.055, 0.45 / Math.max(items.length, 1)),
            clearProps: 'transform,opacity',
          },
          0.06
        );
        // Unmount (or StrictMode's simulated one) reverts the entrance: play it again next mount.
        return () => {
          played.current = false;
        };
      }

      tl.fromTo(
        root,
        { autoAlpha: 0, y: 6 },
        { autoAlpha: 1, y: 0, duration: DUR.enter, clearProps: 'transform,opacity,visibility' }
      ).fromTo(
        items,
        { opacity: 0, y: 8 },
        {
          opacity: 1,
          y: 0,
          duration: 0.32,
          stagger: Math.min(0.045, 0.3 / Math.max(items.length, 1)),
          clearProps: 'transform,opacity',
        },
        0.04
      );
    },
    { scope: ref, dependencies: [stateKey] }
  );

  return ref;
}
