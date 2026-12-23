import React, { useLayoutEffect, useRef } from 'react';
import { gsap, DUR, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';

export interface TabItem<T extends string> {
  id: T;
  label: React.ReactNode;
  /** Optional count shown after the label. */
  count?: number;
  hidden?: boolean;
}

export interface TabsProps<T extends string> {
  tabs: Array<TabItem<T>>;
  value: T;
  onChange: (id: T) => void;
  className?: string;
  /** Accessible name for the tab list. */
  label: string;
}

/**
 * Underline tabs. The indicator glides to the selected tab (GSAP); the row scrolls
 * horizontally on narrow screens. Arrow keys move between tabs.
 */
export function Tabs<T extends string>({ tabs, value, onChange, className, label }: TabsProps<T>) {
  const list = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const first = useRef(true);
  const visible = tabs.filter((t) => !t.hidden);

  useLayoutEffect(() => {
    const el = list.current?.querySelector<HTMLButtonElement>(`[data-tab="${value}"]`);
    if (!el || !bar.current) {
      return;
    }
    const to = { x: el.offsetLeft, width: el.offsetWidth };
    if (first.current || motion.reduced()) {
      gsap.set(bar.current, to);
      first.current = false;
    } else {
      gsap.to(bar.current, { ...to, duration: DUR.enter, ease: 'power3.out' });
    }
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [value, visible.length]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const idx = visible.findIndex((t) => t.id === value);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next =
        visible[(idx + (e.key === 'ArrowRight' ? 1 : -1) + visible.length) % visible.length];
      onChange(next.id);
      list.current?.querySelector<HTMLButtonElement>(`[data-tab="${next.id}"]`)?.focus();
    }
  };

  return (
    <div className={cn('relative border-b border-line', className)}>
      <div
        ref={list}
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="scrollbar-none relative flex gap-1 overflow-x-auto"
      >
        {visible.map((tab) => {
          const active = tab.id === value;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              data-tab={tab.id}
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(tab.id)}
              className={cn(
                'relative flex h-11 shrink-0 items-center gap-2 whitespace-nowrap px-3 text-sm font-semibold transition-colors duration-150',
                active ? 'text-ink' : 'text-ink-muted hover:text-ink-soft'
              )}
            >
              {tab.label}
              {tab.count !== undefined && (
                <span
                  className={cn(
                    'tabular rounded-full px-1.5 text-2xs',
                    active ? 'bg-ink text-canvas' : 'bg-raised text-ink-muted'
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
        <span
          ref={bar}
          aria-hidden
          className="pointer-events-none absolute bottom-0 left-0 h-[3px] rounded-t bg-ink"
        />
      </div>
    </div>
  );
}

export interface SegmentedProps<T extends string> {
  options: Array<{ value: T; label: React.ReactNode; icon?: React.ReactNode }>;
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: 'sm' | 'md';
  className?: string;
}

/** Compact choice between 2–4 options (theme, view mode, method). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  size = 'md',
  className,
}: SegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('inline-flex rounded-control border border-line bg-raised p-0.5', className)}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-[4px] font-semibold transition-colors duration-150',
              size === 'sm' ? 'h-7 px-2.5 text-2xs' : 'h-8 px-3 text-xs',
              active ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
            )}
          >
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
