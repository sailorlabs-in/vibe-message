import React, { useId } from 'react';
import { cn } from '@/utils/cn';

const control =
  'rounded-control border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-ink-muted ' +
  'transition-[border-color,box-shadow] duration-150 hover:border-ink-muted ' +
  'focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary/20 ' +
  'disabled:cursor-not-allowed disabled:bg-raised disabled:opacity-70 ' +
  'aria-[invalid=true]:border-bad aria-[invalid=true]:focus:ring-bad/20';

const hasUnprefixed = (cls: string | undefined, prefix: string) =>
  !!cls && new RegExp(`(^|\\s)${prefix}-`).test(cls);

const controlWidth = (cls?: string) => (hasUnprefixed(cls, 'w') ? '' : 'w-full');
const controlHeight = (cls?: string) => (hasUnprefixed(cls, 'h') ? '' : 'h-10');

export interface FieldProps {
  label: React.ReactNode;
  /** Help text under the control. */
  hint?: React.ReactNode;
  /** Error text; also marks the control invalid. */
  error?: React.ReactNode;
  /** Text shown at the right of the label, e.g. "Optional" or a character count. */
  aside?: React.ReactNode;
  className?: string;
  /** Render prop receives the generated id and aria props to spread on the control. */
  children: (props: {
    id: string;
    'aria-describedby'?: string;
    'aria-invalid'?: boolean;
  }) => React.ReactNode;
}

/**
 * Label + control + hint/error. Usage:
 *   <Field label="Email" error={errors.email}>{(p) => <Input {...p} type="email" />}</Field>
 */
export const Field: React.FC<FieldProps> = ({ label, hint, error, aside, className, children }) => {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold text-ink">
          {label}
        </label>
        {aside && <span className="text-2xs text-ink-muted">{aside}</span>}
      </div>
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-bad">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
};

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...rest }, ref) => (
  <input
    ref={ref}
    className={cn(control, controlWidth(className), controlHeight(className), className)}
    {...rest}
  />
));
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, rows = 4, ...rest }, ref) => (
  <textarea
    ref={ref}
    rows={rows}
    className={cn(
      control,
      controlWidth(className),
      'min-h-[5rem] py-2.5 leading-relaxed',
      className
    )}
    {...rest}
  />
));
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...rest }, ref) => (
  <select
    ref={ref}
    className={cn(
      control,
      controlWidth(className),
      controlHeight(className),
      'appearance-none bg-[length:16px] bg-[right_0.6rem_center] bg-no-repeat pr-9',
      "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23768092' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")]",
      className
    )}
    {...rest}
  >
    {children}
  </select>
));
Select.displayName = 'Select';

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: React.ReactNode;
  description?: React.ReactNode;
}

export const Checkbox: React.FC<CheckboxProps> = ({ label, description, className, ...rest }) => (
  <label
    className={cn(
      'flex cursor-pointer items-start gap-3',
      rest.disabled && 'cursor-not-allowed opacity-60',
      className
    )}
  >
    <input
      type="checkbox"
      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-line-strong accent-[rgb(var(--c-primary))]"
      {...rest}
    />
    <span className="flex flex-col">
      <span className="text-sm font-medium text-ink">{label}</span>
      {description && <span className="text-xs text-ink-muted">{description}</span>}
    </span>
  </label>
);

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
  className?: string;
}

/** On/off control for settings that apply immediately. */
export const Switch: React.FC<SwitchProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled,
  className,
}) => {
  const id = useId();
  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      <label htmlFor={id} className="flex flex-col">
        <span className="text-sm font-semibold text-ink">{label}</span>
        {description && <span className="text-xs text-ink-muted">{description}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 disabled:opacity-50',
          checked ? 'bg-primary' : 'bg-line-strong'
        )}
      >
        <span
          className={cn(
            'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ease-out',
            checked ? 'translate-x-[22px]' : 'translate-x-0.5'
          )}
        />
      </button>
    </div>
  );
};
