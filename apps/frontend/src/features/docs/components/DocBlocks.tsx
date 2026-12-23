import React from 'react';
import { RiLinkM } from '@remixicon/react';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import { cn } from '@/utils/cn';
import { SECTION_OF, sectionMeta, subsectionTitle } from '@/features/docs/docsNav';
import { useDocsNav } from './DocsContext';

/** Scroll margin keeps headings clear of the sticky header (and the mobile contents bar). */
const SCROLL_MARGIN = 'scroll-mt-28 lg:scroll-mt-24';

const HeadingAnchor: React.FC<{ id: string; label: string }> = ({ id, label }) => {
  const { goTo } = useDocsNav();
  return (
    <a
      href={`#${id}`}
      onClick={(e) => {
        e.preventDefault();
        goTo(id);
      }}
      aria-label={`Link to "${label}"`}
      className="ml-2 inline-flex translate-y-[-1px] items-center rounded-control align-middle text-ink-muted opacity-0 transition-opacity duration-150 hover:text-primary focus-visible:opacity-100 group-hover:opacity-100"
    >
      <RiLinkM size={16} aria-hidden />
    </a>
  );
};

/** A top-level docs section. The title comes from `docsNav.ts` so the nav never drifts. */
export const DocSection: React.FC<{ id: string; children: React.ReactNode }> = ({
  id,
  children,
}) => {
  const { title } = sectionMeta(id);
  return (
    <section
      aria-labelledby={id}
      className="border-t border-line pt-12 first:border-t-0 first:pt-0 [&+&]:mt-14"
    >
      <h2
        id={id}
        className={cn('group text-2xl font-extrabold text-ink sm:text-[1.75rem]', SCROLL_MARGIN)}
      >
        {title}
        <HeadingAnchor id={id} label={title} />
      </h2>
      <div className="mt-4 space-y-5">{children}</div>
    </section>
  );
};

/** A subsection heading. Its id must be listed under the section in `docsNav.ts`. */
export const DocHeading: React.FC<{ id: string }> = ({ id }) => {
  const title = subsectionTitle(SECTION_OF[id] ?? '', id);
  return (
    <h3 id={id} className={cn('group pt-5 text-lg font-bold text-ink', SCROLL_MARGIN)}>
      {title}
      <HeadingAnchor id={id} label={title} />
    </h3>
  );
};

/** Running text: paragraphs, lists, inline code and links. */
export const Prose: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => <div className={cn('prose-dispatch [&>*:last-child]:mb-0', className)}>{children}</div>;

/** In-page link that scrolls smoothly and keeps the scrollspy in step. */
export const DocLink: React.FC<{ to: string; children: React.ReactNode }> = ({ to, children }) => {
  const { goTo } = useDocsNav();
  return (
    <a
      href={`#${to}`}
      onClick={(e) => {
        e.preventDefault();
        goTo(to);
      }}
      className="font-medium text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary"
    >
      {children}
    </a>
  );
};

/** Inline code that also works outside `<Prose>`. */
export const Code: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <code className="rounded bg-raised px-1.5 py-0.5 font-mono text-[0.85em] text-ink">
    {children}
  </code>
);

export const Endpoint: React.FC<{ method: 'GET' | 'POST'; path: string }> = ({ method, path }) => (
  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-control border border-line bg-surface px-3 py-2 font-mono text-xs">
    <span className="font-semibold text-primary">{method}</span>
    <span className="break-all text-ink">{path}</span>
  </p>
);

/** Inline code inside tables, captions and callouts (outside `<Prose>`). */
export const M: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <code className="font-mono text-xs text-ink">{children}</code>
);

export interface OptionRow {
  name: string;
  type?: string;
  required?: boolean;
  /** Default value, shown when the table has `showDefault`. */
  def?: React.ReactNode;
  children: React.ReactNode;
}

/** Reference table for options, fields and methods. */
export const OptionTable: React.FC<{
  rows: OptionRow[];
  /** Header of the first column. */
  label?: string;
  /** Hide the type column (e.g. for method tables). */
  hideType?: boolean;
  /** First-column values are labels, not code (renders them in the UI font). */
  plainNames?: boolean;
  /** Adds a "Default" column. */
  showDefault?: boolean;
  caption?: string;
}> = ({ rows, label = 'Option', hideType, plainNames, showDefault, caption }) => (
  <Table framed aria-label={caption}>
    <THead>
      <TR>
        <TH>{label}</TH>
        {!hideType && <TH>Type</TH>}
        {showDefault && <TH>Default</TH>}
        <TH>Description</TH>
      </TR>
    </THead>
    <TBody>
      {rows.map((row) => (
        <TR key={row.name}>
          <TD className="align-top">
            {plainNames ? (
              <span className="whitespace-nowrap text-sm font-semibold text-ink">{row.name}</span>
            ) : (
              <code className="whitespace-nowrap font-mono text-xs font-semibold text-ink">
                {row.name}
              </code>
            )}
            {row.required && <span className="mt-1 block text-2xs text-ink-muted">Required</span>}
          </TD>
          {!hideType && (
            <TD className="align-top">
              <code className="whitespace-nowrap font-mono text-xs text-ink-soft">{row.type}</code>
            </TD>
          )}
          {showDefault && (
            <TD className="align-top">
              {row.def === undefined || row.def === '' ? (
                <span className="text-xs text-ink-muted">none</span>
              ) : typeof row.def === 'string' ? (
                <code className="break-all font-mono text-xs text-ink-soft">{row.def}</code>
              ) : (
                <span className="text-xs text-ink-soft">{row.def}</span>
              )}
            </TD>
          )}
          <TD className="min-w-[14rem] align-top text-sm text-ink-soft">{row.children}</TD>
        </TR>
      ))}
    </TBody>
  </Table>
);

/** Small caption under a code block or card. */
export const Caption: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-xs text-ink-muted">{children}</p>
);

/** Plain table for small matrices: string headers, cell nodes. */
export const SimpleTable: React.FC<{
  headers: string[];
  rows: React.ReactNode[][];
  caption: string;
  /** Index of a column to render in the mono font. */
  codeColumn?: number;
}> = ({ headers, rows, caption, codeColumn }) => (
  <Table framed aria-label={caption}>
    <THead>
      <TR>
        {headers.map((h) => (
          <TH key={h}>{h}</TH>
        ))}
      </TR>
    </THead>
    <TBody>
      {rows.map((row, i) => (
        <TR key={i}>
          {row.map((cell, j) => (
            <TD
              key={j}
              className={cn(
                'align-top text-sm',
                j === 0 ? 'font-semibold text-ink' : 'text-ink-soft',
                j === codeColumn && 'whitespace-nowrap font-mono text-xs',
                j === row.length - 1 && 'min-w-[12rem]'
              )}
            >
              {cell}
            </TD>
          ))}
        </TR>
      ))}
    </TBody>
  </Table>
);
