import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { gsap, DUR, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';

export interface MenuItem {
  label: React.ReactNode;
  onSelect: () => void;
  icon?: React.ReactNode;
  tone?: 'default' | 'danger';
  disabled?: boolean;
  /** Draw a divider above this item. */
  separated?: boolean;
  hidden?: boolean;
}

export interface MenuProps {
  /** The trigger. Receives props to spread onto a button. */
  trigger: (props: {
    onClick: () => void;
    'aria-expanded': boolean;
    'aria-haspopup': 'menu';
    ref: React.Ref<HTMLButtonElement>;
  }) => React.ReactNode;
  items: MenuItem[];
  align?: 'start' | 'end';
  width?: number;
}

/** Dropdown action menu, portalled so it never gets clipped by tables or panels. */
export const Menu: React.FC<MenuProps> = ({ trigger, items, align = 'end', width = 220 }) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !btn.current) {
      return;
    }
    const r = btn.current.getBoundingClientRect();
    const left = align === 'end' ? r.right - width : r.left;
    const fitsBelow = r.bottom + 8 + 320 < window.innerHeight;
    setPos({
      top: fitsBelow ? r.bottom + 6 : Math.max(8, r.top - 6 - (pop.current?.offsetHeight ?? 200)),
      left: Math.min(Math.max(8, left), window.innerWidth - width - 8),
    });
    if (pop.current && !motion.reduced()) {
      gsap.fromTo(
        pop.current,
        { opacity: 0, y: fitsBelow ? -4 : 4 },
        { opacity: 1, y: 0, duration: DUR.micro + 0.04 }
      );
    }
    pop.current?.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus();
  }, [open, align, width]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== 'Escape') {
        return;
      }
      if (
        e.target instanceof Node &&
        (pop.current?.contains(e.target) || btn.current?.contains(e.target))
      ) {
        return;
      }
      setOpen(false);
      if (e instanceof KeyboardEvent) {
        btn.current?.focus();
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') {
      return;
    }
    e.preventDefault();
    const els = Array.from(
      pop.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? []
    );
    const i = els.indexOf(document.activeElement as HTMLButtonElement);
    els[(i + (e.key === 'ArrowDown' ? 1 : -1) + els.length) % els.length]?.focus();
  };

  return (
    <>
      {trigger({
        onClick: () => setOpen((o) => !o),
        'aria-expanded': open,
        'aria-haspopup': 'menu',
        ref: btn,
      })}
      {open &&
        createPortal(
          <div
            ref={pop}
            role="menu"
            onKeyDown={onKeyDown}
            style={{ top: pos.top, left: pos.left, width }}
            className="fixed z-[110] rounded-panel border border-line bg-surface p-1 shadow-pop"
          >
            {items
              .filter((it) => !it.hidden)
              .map((it, i) => (
                <React.Fragment key={i}>
                  {it.separated && <div className="my-1 h-px bg-line" />}
                  <button
                    type="button"
                    role="menuitem"
                    disabled={it.disabled}
                    onClick={() => {
                      setOpen(false);
                      it.onSelect();
                    }}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-left text-sm font-medium outline-none transition-colors disabled:opacity-40',
                      it.tone === 'danger'
                        ? 'text-bad hover:bg-bad-soft focus-visible:bg-bad-soft'
                        : 'text-ink hover:bg-raised focus-visible:bg-raised'
                    )}
                  >
                    {it.icon && <span className="shrink-0 opacity-80">{it.icon}</span>}
                    {it.label}
                  </button>
                </React.Fragment>
              ))}
          </div>,
          document.body
        )}
    </>
  );
};
