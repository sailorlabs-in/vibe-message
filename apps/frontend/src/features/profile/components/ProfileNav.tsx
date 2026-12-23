import React, { useLayoutEffect, useRef } from 'react';
import type { RemixiconComponentType } from '@remixicon/react';
import { gsap, DUR, EASE, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';

export interface ProfileNavItem<T extends string> {
  id: T;
  label: string;
  Icon: RemixiconComponentType;
  /** Short status shown at the right, e.g. "On" or "Blocked". */
  aside?: React.ReactNode;
  danger?: boolean;
}

interface ProfileNavProps<T extends string> {
  items: Array<ProfileNavItem<T>>;
  value: T;
  onChange: (id: T) => void;
}

/**
 * Vertical section list for desktop. A marker on the left glides to the selected item
 * (GSAP), mirroring the underline of <Tabs> on mobile.
 */
export function ProfileNav<T extends string>({ items, value, onChange }: ProfileNavProps<T>) {
  const list = useRef<HTMLUListElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const first = useRef(true);

  useLayoutEffect(() => {
    const el = list.current?.querySelector<HTMLElement>(`[data-section="${value}"]`);
    if (!el || !marker.current) {
      return;
    }
    const to = { y: el.offsetTop, height: el.offsetHeight };
    if (first.current || motion.reduced()) {
      gsap.set(marker.current, to);
      first.current = false;
    } else {
      gsap.to(marker.current, { ...to, duration: DUR.enter, ease: EASE.out });
    }
  }, [value, items.length]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') {
      return;
    }
    e.preventDefault();
    const idx = items.findIndex((i) => i.id === value);
    const next = items[(idx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length];
    onChange(next.id);
    list.current?.querySelector<HTMLButtonElement>(`[data-section="${next.id}"] button`)?.focus();
  };

  return (
    <nav aria-label="Account settings sections">
      <ul ref={list} className="relative space-y-0.5" onKeyDown={onKeyDown}>
        <span
          ref={marker}
          aria-hidden
          className="pointer-events-none absolute left-0 top-0 w-[3px] rounded-full bg-ink"
        />
        {items.map(({ id, label, Icon, aside, danger }) => {
          const active = id === value;
          return (
            <li key={id} data-section={id}>
              <button
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onChange(id)}
                className={cn(
                  'flex h-10 w-full items-center gap-3 rounded-control pl-4 pr-2 text-left text-sm font-semibold transition-colors duration-150',
                  active
                    ? 'bg-surface text-ink'
                    : danger
                      ? 'text-bad hover:bg-bad-soft'
                      : 'text-ink-soft hover:bg-raised hover:text-ink'
                )}
              >
                <Icon size={18} className={cn('shrink-0', active ? 'text-ink' : 'opacity-80')} />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {aside}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
