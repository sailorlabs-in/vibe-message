import React, { useRef } from 'react';
import { DUR, EASE, gsap, motion, useGSAP } from '@/lib/gsap';
import { cn } from '@/utils/cn';
import { DOC_GROUPS } from '@/features/docs/docsNav';
import { useDocsNav } from './DocsContext';

/**
 * Left section nav (desktop). A single bar glides to the section being read; that is the
 * page's only animation. Item and group-title heights are fixed so offsets never depend on
 * font loading.
 */
export const DocsSidebar: React.FC = () => {
  const { activeSection, goTo } = useDocsNav();
  const nav = useRef<HTMLElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);

  useGSAP(
    () => {
      const root = nav.current;
      const item = root?.querySelector<HTMLElement>(`[data-nav="${activeSection}"]`);
      if (!root || !item || !bar.current) {
        return;
      }
      const y = item.offsetTop;
      if (!placed.current || motion.reduced()) {
        gsap.set(bar.current, { y, autoAlpha: 1 });
        placed.current = true;
      } else {
        gsap.to(bar.current, { y, duration: DUR.enter, ease: EASE.out, overwrite: 'auto' });
      }
      // Keep the active item inside the nav's own scroll area (never scroll the window here).
      const top = item.offsetTop - root.scrollTop;
      if (top < 48 || top > root.clientHeight - 48) {
        root.scrollTop = item.offsetTop - root.clientHeight / 3;
      }
    },
    { scope: nav, dependencies: [activeSection] }
  );

  return (
    <nav
      ref={nav}
      aria-label="Documentation"
      className="scrollbar-thin sticky top-16 max-h-[calc(100vh-4rem)] overflow-y-auto pb-10 pt-2"
    >
      <span
        ref={bar}
        aria-hidden
        className="pointer-events-none invisible absolute left-0 top-0 h-8 w-0.5 rounded-full bg-primary opacity-0"
      />
      {DOC_GROUPS.map((group) => (
        <div key={group.title} className="mt-6 first-of-type:mt-0">
          <p className="flex h-7 items-center text-xs font-bold text-ink">{group.title}</p>
          <ul className="border-l border-line">
            {group.sections.map((s) => {
              const active = s.id === activeSection;
              return (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    data-nav={s.id}
                    aria-current={active ? 'location' : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      goTo(s.id);
                    }}
                    className={cn(
                      'flex h-8 items-center truncate rounded-r-control pl-4 pr-2 text-sm transition-colors duration-150 focus-visible:outline-offset-[-2px]',
                      active
                        ? 'font-semibold text-ink'
                        : 'text-ink-soft hover:bg-raised/60 hover:text-ink'
                    )}
                  >
                    {s.title}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
};
