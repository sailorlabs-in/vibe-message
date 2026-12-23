import React from 'react';
import { Field, Input, Segmented } from '@/components/ui';
import { SOLAR_PRESETS, SolarIcon } from '@/utils/solarIcons';
import { cn } from '@/utils/cn';

export type PushIconMode = 'none' | 'preset' | 'emoji' | 'url';

export interface PushIconPickerProps {
  mode: PushIconMode;
  value: string;
  onModeChange: (mode: PushIconMode) => void;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string;
}

const MODE_HINT: Record<PushIconMode, string> = {
  none: 'Devices show your site icon or the default from your service worker.',
  preset:
    'Sent as a Solar icon id. Your own UI can render it; browser system notifications need an image URL.',
  emoji: 'Sent as text. Browser system notifications need an image URL to show an icon.',
  url: 'A square PNG or JPG over https, 192 × 192 px or larger.',
};

/** Notification icon: none, a Solar preset, an emoji, or an image URL. */
export const PushIconPicker: React.FC<PushIconPickerProps> = ({
  mode,
  value,
  onModeChange,
  onChange,
  disabled,
  error,
}) => {
  const switchMode = (next: PushIconMode) => {
    if (disabled || next === mode) {
      return;
    }
    onModeChange(next);
    onChange(next === 'preset' ? SOLAR_PRESETS[0].id : '');
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-ink">Icon</span>
        <Segmented
          label="Icon type"
          size="sm"
          value={mode}
          onChange={switchMode}
          options={[
            { value: 'none', label: 'None' },
            { value: 'preset', label: 'Preset' },
            { value: 'emoji', label: 'Emoji' },
            { value: 'url', label: 'Image URL' },
          ]}
        />
      </div>

      {mode === 'preset' && (
        <div role="radiogroup" aria-label="Preset icon" className="flex flex-wrap gap-1.5">
          {SOLAR_PRESETS.map((preset) => {
            const active = value === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={preset.label}
                title={preset.label}
                disabled={disabled}
                onClick={() => onChange(preset.id)}
                className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-control border transition-colors duration-150 disabled:opacity-50',
                  active
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink'
                )}
              >
                <SolarIcon icon={preset.id} className="h-5 w-5" />
              </button>
            );
          })}
        </div>
      )}

      {mode === 'emoji' && (
        <Field label="Emoji" error={error}>
          {(p) => (
            <Input
              {...p}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="🎉"
              maxLength={8}
              className="w-24 text-center text-lg"
              disabled={disabled}
            />
          )}
        </Field>
      )}

      {mode === 'url' && (
        <Field label="Icon URL" error={error}>
          {(p) => (
            <Input
              {...p}
              type="url"
              inputMode="url"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="https://example.com/icon.png"
              disabled={disabled}
            />
          )}
        </Field>
      )}

      <p className="text-xs text-ink-muted">{MODE_HINT[mode]}</p>
    </div>
  );
};
