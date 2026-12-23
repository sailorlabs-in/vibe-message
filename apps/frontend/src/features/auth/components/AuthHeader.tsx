import React from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { cn } from '@/utils/cn';

/** Page title and one line of context at the top of every auth screen. */
export const AuthHeader: React.FC<{ title: React.ReactNode; children?: React.ReactNode }> = ({
  title,
  children,
}) => (
  <header className="mb-8">
    <h1 className="text-2xl font-extrabold text-ink">{title}</h1>
    {children && <p className="mt-2 text-sm leading-relaxed text-ink-soft">{children}</p>}
  </header>
);

/** Inline text link used for the secondary actions under auth forms. */
export const AuthLink: React.FC<LinkProps> = ({ className, ...rest }) => (
  <Link
    className={cn(
      'rounded-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/20',
      typeof className === 'string' ? className : undefined
    )}
    {...rest}
  />
);
