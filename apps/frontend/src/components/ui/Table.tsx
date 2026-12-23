import React, { useRef } from 'react';
import { gsap, useGSAP, motion } from '@/lib/gsap';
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
      'scrollbar-thin relative w-full overflow-x-auto',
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

/**
 * Table body. The first time it renders rows (data arrived), they stagger in.
 * Rows added later are left to the screen (e.g. a "created" highlight).
 */
export const TBody: React.FC<React.HTMLAttributes<HTMLTableSectionElement>> = ({
  className,
  ...rest
}) => {
  const ref = useRef<HTMLTableSectionElement>(null);
  const played = useRef(false);
  useGSAP(
    () => {
      const rows = ref.current?.rows;
      if (played.current || !rows || rows.length === 0) {
        return;
      }
      played.current = true;
      if (motion.reduced()) {
        return;
      }
      gsap.fromTo(
        Array.from(rows).slice(0, 30),
        { opacity: 0, y: 6 },
        {
          opacity: 1,
          y: 0,
          duration: 0.32,
          stagger: Math.min(0.03, 0.5 / rows.length),
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );
    },
    { scope: ref, dependencies: [React.Children.count(rest.children)] }
  );
  return <tbody ref={ref} className={cn('divide-y divide-line', className)} {...rest} />;
};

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
