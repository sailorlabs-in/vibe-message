import React from 'react';
import { cn } from '@/utils/cn';
import { DispatchLoader } from './DispatchLoader';

export const Spinner: React.FC<{ size?: number; className?: string; label?: string }> = ({
  size = 16,
  className,
  label,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    role={label ? 'status' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
    className={cn('animate-spin', className)}
  >
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

/**
 * Loading state for a whole region or route: the live dispatch loader, centred.
 * Use `<Spinner>` only inside buttons and other small controls.
 */
export const LoadingBlock: React.FC<{
  label?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ label = 'Loading', className, size = 'md' }) => (
  <div className={cn('flex min-h-[40vh] items-center justify-center px-4', className)}>
    <DispatchLoader label={label} size={size} />
  </div>
);
