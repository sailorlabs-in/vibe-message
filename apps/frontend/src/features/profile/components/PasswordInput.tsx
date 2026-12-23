import React, { useState } from 'react';
import { RiEyeLine, RiEyeOffLine } from '@remixicon/react';
import { IconButton, Input } from '@/components/ui';
import { cn } from '@/utils/cn';

type PasswordInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>;

/** Password field with a show/hide toggle inside the control. */
export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, ...rest }, ref) => {
    const [shown, setShown] = useState(false);
    return (
      <div className="relative">
        <Input
          {...rest}
          ref={ref}
          type={shown ? 'text' : 'password'}
          className={cn('pr-11', className)}
        />
        <IconButton
          label={shown ? 'Hide password' : 'Show password'}
          size="sm"
          onClick={() => setShown((s) => !s)}
          disabled={rest.disabled}
          className="absolute right-1 top-1"
        >
          {shown ? <RiEyeOffLine size={16} /> : <RiEyeLine size={16} />}
        </IconButton>
      </div>
    );
  }
);
PasswordInput.displayName = 'PasswordInput';
