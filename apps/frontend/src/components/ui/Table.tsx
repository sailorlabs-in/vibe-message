import React from 'react';
import { cn } from '@/utils/cn';

/**
 * Data tables. Wrap in a <Panel> (or use `framed`) and let it scroll horizontally on
 * small screens. For mobile-heavy lists consider hiding low-value columns with
 * `hidden md:table-cell`.
 */
export const Table: React.FC<
  React.TableHTMLAttributes<HTMLTableElement> & { framed?: boolean }
> = ({ className, framed, ...rest }) => (
  <div
    className={cn(
      'scrollbar-thin w-full overflow-x-auto',
      framed && 'rounded-panel border border-line bg-surface'
    )}
  >
    <table className={cn('w-full border-collapse text-left text-sm', className)} {...rest} />
  </div>
);

export const THead: React.FC<React.HTMLAttributes<HTMLTableSectionElement>> = ({
  className,
  ...rest
}) => <thead className={cn('border-b border-line bg-canvas/60', className)} {...rest} />;

export const TBody: React.FC<React.HTMLAttributes<HTMLTableSectionElement>> = ({
  className,
  ...rest
}) => <tbody className={cn('divide-y divide-line', className)} {...rest} />;

export const TR: React.FC<
  React.HTMLAttributes<HTMLTableRowElement> & { interactive?: boolean }
> = ({ className, interactive, ...rest }) => (
  <tr
    className={cn(interactive && 'cursor-pointer transition-colors hover:bg-raised/60', className)}
    {...rest}
  />
);

export const TH: React.FC<React.ThHTMLAttributes<HTMLTableCellElement>> = ({
  className,
  ...rest
}) => (
  <th
    scope="col"
    className={cn('whitespace-nowrap px-4 py-2.5 text-xs font-semibold text-ink-muted', className)}
    {...rest}
  />
);

export const TD: React.FC<React.TdHTMLAttributes<HTMLTableCellElement>> = ({
  className,
  ...rest
}) => <td className={cn('px-4 py-3 align-middle text-ink', className)} {...rest} />;
