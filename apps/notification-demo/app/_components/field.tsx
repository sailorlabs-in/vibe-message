'use client';

import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/app/_lib/cn';
import { IconEye, IconEyeOff } from './icons';

const inputClass =
  'h-10 w-full min-w-0 rounded-control border border-line-strong bg-surface px-3 text-sm text-ink ' +
  'placeholder:text-ink-muted transition-[border-color,box-shadow] duration-150 ' +
  'hover:border-ink-muted focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/20';

export interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  hint?: ReactNode;
  /** Mono for keys and ids. */
  mono?: boolean;
  /** Masks the value with a show/hide toggle. */
  secret?: boolean;
  /** Rendered at the end of the input, e.g. a small action button. */
  action?: ReactNode;
}

export function Field({
  label,
  value,
  onValueChange,
  hint,
  mono,
  secret,
  action,
  className,
  ...rest
}: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const [revealed, setRevealed] = useState(false);
  const trailing = secret || action;

  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          type={secret && !revealed ? 'password' : 'text'}
          spellCheck={false}
          autoComplete="off"
          aria-describedby={hint ? hintId : undefined}
          className={cn(inputClass, mono && 'font-mono text-xs', trailing ? 'pr-11' : undefined)}
          {...rest}
        />
        {secret ? (
          <button
            type="button"
            onClick={() => setRevealed((v) => !v)}
            aria-label={revealed ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            aria-pressed={revealed}
            className="absolute right-1 top-1 inline-flex h-8 w-8 items-center justify-center rounded-control text-ink-muted transition-colors hover:bg-raised hover:text-ink"
          >
            {revealed ? <IconEyeOff /> : <IconEye />}
          </button>
        ) : (
          action && <div className="absolute right-1 top-1">{action}</div>
        )}
      </div>
      {hint && (
        <p id={hintId} className="mt-1.5 text-2xs text-ink-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
