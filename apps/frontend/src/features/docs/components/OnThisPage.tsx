import React from 'react';
import { cn } from '@/utils/cn';
import { sectionMeta } from '@/features/docs/docsNav';
import { useDocsNav } from './DocsContext';

/** Right-hand list of the current section's subsections (wide screens only). */
export const OnThisPage: React.FC = () => {
  const { active, activeSection, goTo } = useDocsNav();
  const section = sectionMeta(activeSection);

  return (
    <nav
      aria-label="In this section"
      className="scrollbar-thin sticky top-16 max-h-[calc(100vh-4rem)] overflow-y-auto pb-10 pt-2"
    >
      <p className="flex h-7 items-center text-xs font-bold text-ink">In this section</p>
      <ul className="mt-1 space-y-0.5 text-xs">
        {section.subsections.map((sub) => {
          const current = sub.id === active;
          return (
            <li key={sub.id}>
              <a
                href={`#${sub.id}`}
                aria-current={current ? 'location' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  goTo(sub.id);
                }}
                className={cn(
                  'block rounded-control py-1 leading-snug transition-colors duration-150',
                  current ? 'font-semibold text-primary' : 'text-ink-muted hover:text-ink'
                )}
              >
                {sub.title}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
