import React from 'react';
import { RiComputerLine, RiMoonLine, RiSunLine } from '@remixicon/react';
import { useTheme } from '@/context/ThemeContext';
import { cn } from '@/utils/cn';

const options = [
  { value: 'light', label: 'Light', Icon: RiSunLine },
  { value: 'dark', label: 'Dark', Icon: RiMoonLine },
  { value: 'system', label: 'System', Icon: RiComputerLine },
] as const;

/** Three-way theme choice. `onRail` styles it for the dark app sidebar. */
export const ThemeSwitcher: React.FC<{ onRail?: boolean; className?: string }> = ({
  onRail,
  className,
}) => {
  const { theme, setTheme } = useTheme();
  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      className={cn(
        'inline-flex rounded-control p-0.5',
        onRail ? 'bg-rail-hover' : 'border border-line bg-raised',
        className
      )}
    >
      {options.map(({ value, label, Icon }) => {
        const active = theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => setTheme(value)}
            className={cn(
              'inline-flex h-7 w-8 items-center justify-center rounded-[4px] transition-colors',
              onRail
                ? active
                  ? 'bg-rail text-rail-fg'
                  : 'text-rail-muted hover:text-rail-fg'
                : active
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
            )}
          >
            <Icon size={15} />
          </button>
        );
      })}
    </div>
  );
};
