import React from 'react';
import { cn } from '@/utils/cn';

/**
 * A bordered surface for one group of related content. Do not nest panels and do not
 * wrap every item in its own panel: lists and data belong in a <Table> or a divided list.
 */
export const Panel: React.FC<
  React.HTMLAttributes<HTMLElement> & { as?: 'section' | 'div' | 'article' }
> = ({ as: Tag = 'section', className, ...rest }) => (
  <Tag className={cn('rounded-panel border border-line bg-surface', className)} {...rest} />
);

export interface PanelHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const PanelHeader: React.FC<PanelHeaderProps> = ({
  title,
  description,
  actions,
  className,
}) => (
  <div
    className={cn(
      'flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4',
      className
    )}
  >
    <div className="min-w-0">
      <h2 className="text-base font-bold text-ink">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-ink-muted">{description}</p>}
    </div>
    {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
  </div>
);

export const PanelBody: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...rest
}) => <div className={cn('px-5 py-5', className)} {...rest} />;

export interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Small context line above the title, e.g. a back link. Not an all-caps eyebrow. */
  back?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

/** Top of every app screen: title left, actions right. */
export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  back,
  actions,
  className,
}) => (
  <header className={cn('mb-8 flex flex-wrap items-end justify-between gap-4', className)}>
    <div className="min-w-0">
      {back && <div className="mb-3">{back}</div>}
      <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">{title}</h1>
      {description && (
        <p className="mt-2 max-w-prose text-sm text-ink-soft sm:text-base">{description}</p>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </header>
);

/** Label/value rows for read-only details. */
export const DescriptionList: React.FC<{
  items: Array<{ label: React.ReactNode; value: React.ReactNode }>;
  className?: string;
}> = ({ items, className }) => (
  <dl className={cn('divide-y divide-line', className)}>
    {items.map((item, i) => (
      <div key={i} className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
        <dt className="text-sm text-ink-muted">{item.label}</dt>
        <dd className="min-w-0 text-sm text-ink">{item.value}</dd>
      </div>
    ))}
  </dl>
);
