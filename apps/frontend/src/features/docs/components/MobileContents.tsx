import React, { useEffect, useId, useRef, useState } from 'react';
import { RiArrowDownSLine, RiListUnordered } from '@remixicon/react';
import { cn } from '@/utils/cn';
import { DOC_GROUPS, sectionMeta } from '@/features/docs/docsNav';
import { useDocsNav } from './DocsContext';

/**
 * Below `lg`: a sticky "Contents" bar under the site header that shows the current section
 * and opens the full list as an overlay (so opening it never shifts the page).
 */
export const MobileContents: React.FC = () => {
  const { activeSection, goTo } = useDocsNav();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onPointer = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return (
    <div
      ref={root}
      className="sticky top-16 z-30 border-y border-line bg-canvas/95 backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto max-w-page px-4 sm:px-6">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
          className="flex h-12 w-full items-center gap-2 text-left text-sm"
        >
          <RiListUnordered size={18} className="shrink-0 text-ink-soft" aria-hidden />
          <span className="font-semibold text-ink">Contents</span>
          <span className="min-w-0 truncate text-ink-muted">
            {sectionMeta(activeSection).title}
          </span>
          <RiArrowDownSLine
            size={18}
            aria-hidden
            className={cn(
              'ml-auto shrink-0 text-ink-soft transition-transform duration-200',
              open && 'rotate-180'
            )}
          />
        </button>
      </div>
      {open && (
        <div
          id={panelId}
          className="scrollbar-thin absolute inset-x-0 top-full max-h-[70vh] overflow-y-auto border-b border-line bg-canvas shadow-pop"
        >
          <nav aria-label="Documentation" className="mx-auto max-w-page px-4 pb-5 pt-2 sm:px-6">
            {DOC_GROUPS.map((group) => (
              <div key={group.title} className="mt-4 first:mt-0">
                <p className="py-1 text-xs font-bold text-ink">{group.title}</p>
                <ul className="border-l border-line">
                  {group.sections.map((s) => {
                    const active = s.id === activeSection;
                    return (
                      <li key={s.id}>
                        <a
                          href={`#${s.id}`}
                          aria-current={active ? 'location' : undefined}
                          onClick={(e) => {
                            e.preventDefault();
                            setOpen(false);
                            goTo(s.id);
                          }}
                          className={cn(
                            '-ml-px flex min-h-[2.5rem] items-center border-l-2 pl-4 text-sm',
                            active
                              ? 'border-primary font-semibold text-ink'
                              : 'border-transparent text-ink-soft'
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
        </div>
      )}
    </div>
  );
};
