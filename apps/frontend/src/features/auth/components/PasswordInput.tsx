import React, { useState } from 'react';
import { RiEyeLine, RiEyeOffLine } from '@remixicon/react';
import { Input } from '@/components/ui';
import { cn } from '@/utils/cn';

type PasswordInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>;

/** Password input with a show/hide toggle inside the right edge. Spread `<Field>` props on it. */
export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, ...rest }, ref) => {
    const [visible, setVisible] = useState(false);
    return (
      <div className="relative">
        <Input
          ref={ref}
          type={visible ? 'text' : 'password'}
          spellCheck={false}
          autoCapitalize="none"
          className={cn('pr-11', className)}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-control text-ink-muted transition-colors duration-150 hover:text-ink focus-visible:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/20"
        >
          {visible ? <RiEyeOffLine size={18} /> : <RiEyeLine size={18} />}
        </button>
      </div>
    );
  }
);
PasswordInput.displayName = 'PasswordInput';
