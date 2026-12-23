import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from '@/lib/gsap';

/** Distance from the top of the viewport (sticky header + breathing room) that counts as "current". */
export const SPY_LINE = 128;

/**
 * Tracks which heading the reader is in: the last heading whose top has passed
 * `SPY_LINE`. When the end of the content is on screen, the last heading wins, so
 * short final sections still get highlighted.
 *
 * `goTo(id)` scrolls to a heading, writes `#id` to the URL without a router navigation,
 * and holds the highlight on the target until the scroll settles, so the nav doesn't
 * flick through every section on the way.
 */
export function useScrollSpy(ids: string[], contentRef: React.RefObject<HTMLElement>) {
  const [active, setActive] = useState(ids[0]);
  const lockUntil = useRef(0);
  const jumpTarget = useRef<string | null>(null);

  useEffect(() => {
    const els = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (els.length === 0) {
      return;
    }
    let frame = 0;

    const compute = () => {
      frame = 0;
      if (Date.now() < lockUntil.current) {
        return;
      }
      let current = els[0].id;
      for (const el of els) {
        if (el.getBoundingClientRect().top <= SPY_LINE) {
          current = el.id;
        } else {
          break;
        }
      }
      const content = contentRef.current;
      const last = els[els.length - 1];
      if (
        content &&
        content.getBoundingClientRect().bottom <= window.innerHeight &&
        last.getBoundingClientRect().top < window.innerHeight
      ) {
        // At the end of the page: keep a heading the reader jumped to if it's on screen.
        const jumped = jumpTarget.current ? document.getElementById(jumpTarget.current) : null;
        const top = jumped ? jumped.getBoundingClientRect().top : -1;
        current = jumped && top >= 0 && top < window.innerHeight ? jumped.id : last.id;
      }
      setActive(current);
    };

    const schedule = () => {
      if (!frame) {
        frame = window.requestAnimationFrame(compute);
      }
    };

    const release = () => {
      lockUntil.current = 0;
      schedule();
    };

    compute();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('scrollend', release);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scrollend', release);
      if (frame) {
        window.cancelAnimationFrame(frame);
      }
    };
  }, [ids, contentRef]);

  const goTo = useCallback((id: string) => {
    const el = document.getElementById(id);
    if (!el) {
      return;
    }
    const smooth = !motion.reduced();
    // Browsers without `scrollend` fall back to the timeout.
    lockUntil.current = smooth ? Date.now() + 900 : 0;
    jumpTarget.current = id;
    setActive(id);
    el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    window.history.replaceState(window.history.state, '', `#${id}`);
  }, []);

  return { active, goTo };
}
