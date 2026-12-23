import React, { useCallback, useRef } from 'react';
import type { User } from '@/store/api';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';

/** Seconds from launch until the clone lands on its table row. */
export const FLIGHT_LANDING_S = 0.62;

interface PendingFlight {
  userId: number;
  clone: HTMLElement;
  rect: DOMRect;
}

/**
 * "Approved users fly from the pending panel into the table."
 *
 * `prepare(user, rowEl)` runs on click, before the request: it snapshots the pending row
 * (a DOM clone without its buttons) and its position. Once the user shows up as APPROVED
 * in `users`, the clone is launched in a fixed, clipped layer (so it can never widen the
 * page), lifts, travels to the user's table row and dissolves into it while the row fades
 * in. If the row is filtered out or off screen, the clone just lifts away. `cancel(id)`
 * drops a flight whose request failed.
 *
 * `highlightDelays` tells `UsersTable` to hold its status highlight until landing.
 */
export function useApprovalFlight(
  users: User[],
  tableRoot: React.RefObject<HTMLElement>,
  highlightDelays: React.MutableRefObject<Map<number, number>>
) {
  const layer = useRef<HTMLDivElement>(null);
  const pending = useRef<PendingFlight | null>(null);

  const prepare = useCallback(
    (user: User, from: HTMLElement | null) => {
      if (!from || motion.reduced()) {
        return;
      }
      const clone = from.cloneNode(true) as HTMLElement;
      clone.querySelector('[data-pending-actions]')?.remove();
      clone.removeAttribute('data-pending-row');
      pending.current = { userId: user.id, clone, rect: from.getBoundingClientRect() };
      highlightDelays.current.set(user.id, FLIGHT_LANDING_S);
    },
    [highlightDelays]
  );

  const cancel = useCallback(
    (userId: number) => {
      if (pending.current?.userId === userId) {
        pending.current = null;
      }
      highlightDelays.current.delete(userId);
    },
    [highlightDelays]
  );

  useGSAP(
    () => {
      const flight = pending.current;
      const host = layer.current;
      if (!flight || !host) {
        return;
      }
      const user = users.find((u) => u.id === flight.userId);
      if (!user || user.status !== 'APPROVED') {
        return;
      }
      pending.current = null;

      const { clone, rect } = flight;
      Object.assign(clone.style, {
        position: 'absolute',
        top: `${rect.top}px`,
        left: `${rect.left}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        margin: '0',
      });
      clone.classList.add('rounded-panel', 'border', 'border-ok/50', 'bg-surface', 'shadow-lg');
      host.appendChild(clone);

      const row = tableRoot.current?.querySelector<HTMLElement>(`[data-user-row="${user.id}"]`);
      const target = row?.getBoundingClientRect();
      const visible = !!target && target.bottom > 0 && target.top < window.innerHeight;

      const tl = gsap.timeline({ onComplete: () => clone.remove() });
      tl.to(clone, { y: -6, scale: 1.015, duration: 0.14, ease: EASE.out });

      if (row && target && visible) {
        const dy = target.top + target.height / 2 - (rect.top + rect.height / 2);
        gsap.set(row, { opacity: 0 });
        tl.to(clone, {
          y: dy,
          scale: 1,
          duration: FLIGHT_LANDING_S - 0.14,
          ease: 'power2.inOut',
        })
          .to(clone, { opacity: 0, duration: DUR.exit, ease: EASE.in })
          .to(row, { opacity: 1, duration: DUR.enter, ease: EASE.out, clearProps: 'opacity' }, '<');
      } else {
        highlightDelays.current.delete(user.id);
        tl.to(clone, { y: -24, opacity: 0, duration: DUR.enter, ease: EASE.in });
      }
    },
    { dependencies: [users], scope: layer }
  );

  const flightLayer = (
    <div
      ref={layer}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
    />
  );

  return { prepare, cancel, flightLayer };
}
