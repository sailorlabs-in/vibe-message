import React from 'react';
import { cn } from '@/utils/cn';

/** Bottom bar of a settings panel: an optional note on the left, actions on the right. */
export const SectionFooter: React.FC<{
  note?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ note, children, className }) => (
  <div
    className={cn(
      'flex flex-col-reverse gap-3 border-t border-line px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between',
      className
    )}
  >
    <p className="text-xs text-ink-muted">{note}</p>
    <div className="flex flex-wrap items-center justify-end gap-2">{children}</div>
  </div>
);
