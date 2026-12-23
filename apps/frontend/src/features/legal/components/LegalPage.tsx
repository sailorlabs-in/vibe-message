import React, { useEffect } from 'react';

export interface LegalSection {
  id: string;
  title: string;
  body: React.ReactNode;
}

export interface LegalPageProps {
  title: string;
  subtitle: string;
  updated?: string;
  intro?: React.ReactNode;
  sections: LegalSection[];
  /** Browser tab title. */
  documentTitle: string;
}

/** Shared shell for the license and terms: title, on-page contents and readable prose. */
export const LegalPage: React.FC<LegalPageProps> = ({
  title,
  subtitle,
  updated,
  intro,
  sections,
  documentTitle,
}) => {
  useEffect(() => {
    document.title = documentTitle;
  }, [documentTitle]);

  return (
    <div className="mx-auto max-w-page px-4 pb-24 pt-12 sm:px-6 sm:pt-16">
      <header className="max-w-prose border-b border-line pb-8">
        <h1 className="font-display text-5xl font-normal !tracking-[0.01em] text-ink sm:text-6xl">
          {title}
        </h1>
        <p className="mt-3 text-lg text-ink-soft">{subtitle}</p>
        {updated && <p className="mt-2 text-sm text-ink-muted">Last updated {updated}</p>}
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-16">
        <nav aria-labelledby="legal-toc" className="lg:sticky lg:top-24 lg:self-start">
          <h2 id="legal-toc" className="text-sm font-bold text-ink">
            On this page
          </h2>
          <ol className="mt-3 space-y-1 border-l border-line">
            {sections.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="-ml-px block border-l border-transparent py-1 pl-3 text-sm text-ink-soft hover:border-ink-muted hover:text-ink"
                >
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <article className="prose-dispatch">
          {intro}
          {sections.map((s) => (
            <section
              key={s.id}
              id={s.id}
              aria-labelledby={`${s.id}-title`}
              className="scroll-mt-20"
            >
              <h2 id={`${s.id}-title`}>{s.title}</h2>
              {s.body}
            </section>
          ))}
        </article>
      </div>
    </div>
  );
};
