import type { RefObject } from 'react';
import { EASE, gsap, motion, ScrollTrigger, useGSAP } from '@/lib/gsap';

const START = 'top 88%';

/**
 * Scroll entrances for the landing sections, batched so elements entering together
 * animate as one staggered group, and each only once:
 * - `[data-reveal-heading]` (MaskedHeading): words rise out of their masks.
 * - `[data-reveal]`: paragraphs, list items and code blocks rise 24px and fade in.
 * - `[data-hand-arrow]`: the HandNote arrows draw their stroke.
 *
 * Only y and opacity move, so nothing can push the page wider. Reduced motion: no-op,
 * the markup is already in its final state.
 */
export function useLandingReveal(scope: RefObject<HTMLElement>) {
  useGSAP(
    (_ctx, contextSafe) => {
      if (motion.reduced() || !contextSafe) {
        return;
      }
      const q = gsap.utils.selector(scope);
      const headings = q('[data-reveal-heading]');
      const items = q('[data-reveal]');
      const arrows = q('[data-hand-arrow]') as unknown as SVGPathElement[];

      headings.forEach((h) => gsap.set(h.querySelectorAll('[data-word]'), { yPercent: 115 }));
      gsap.set(items, { opacity: 0, y: 24 });
      arrows.forEach((a) => {
        const len = a.getTotalLength();
        gsap.set(a, { strokeDasharray: len, strokeDashoffset: len });
      });

      const done = new WeakSet<Element>();
      const fresh = (els: Element[]) => els.filter((el) => !done.has(el) && done.add(el));

      // Elements already scrolled past (a jump down the page) snap to their final state,
      // so the stagger is spent only on what is on screen.
      const onScreen = (el: Element) => el.getBoundingClientRect().bottom > 0;

      const revealHeadings = contextSafe((els: Element[]) => {
        const list = fresh(els);
        list
          .filter((h) => !onScreen(h))
          .forEach((h) => gsap.set(h.querySelectorAll('[data-word]'), { yPercent: 0 }));
        list.filter(onScreen).forEach((h, i) =>
          gsap.to(h.querySelectorAll('[data-word]'), {
            yPercent: 0,
            duration: 0.95,
            ease: 'power4.out',
            stagger: 0.045,
            delay: i * 0.08,
          })
        );
      });
      const revealItems = contextSafe((els: Element[]) => {
        const list = fresh(els);
        const visible = list.filter(onScreen);
        const passed = list.filter((el) => !visible.includes(el));
        if (passed.length) {
          gsap.set(passed, { opacity: 1, y: 0 });
        }
        if (visible.length) {
          gsap.to(visible, { opacity: 1, y: 0, duration: 0.7, ease: EASE.out, stagger: 0.08 });
        }
      });
      const drawArrows = contextSafe((els: Element[]) => {
        const list = fresh(els);
        if (list.length) {
          gsap.to(list, { strokeDashoffset: 0, duration: 0.8, ease: 'power2.inOut', delay: 0.3 });
        }
      });

      // onLeave too: a jump past the element (a #self-host link) still reveals it.
      const batch = (targets: Element[], fn: (els: Element[]) => void) => {
        if (targets.length) {
          ScrollTrigger.batch(targets, { start: START, onEnter: fn, onEnterBack: fn, onLeave: fn });
        }
      };

      batch(headings, revealHeadings);
      batch(items, revealItems);
      batch(arrows, drawArrows);
    },
    { scope }
  );
}
