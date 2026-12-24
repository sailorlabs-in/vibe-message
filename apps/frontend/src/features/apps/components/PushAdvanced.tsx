import React, { useId, useRef, useState } from 'react';
import { RiAddLine, RiArrowDownSLine, RiDeleteBinLine } from '@remixicon/react';
import { SdkLimits } from '@vibe-message/shared-constants';
import { Button, Callout, Checkbox, Field, IconButton, Input, Select } from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';
import {
  TTL_OPTIONS,
  URGENCY_OPTIONS,
  type AdvancedDraft,
  type AdvancedErrors,
  type TtlChoice,
} from './PushAdvancedUtils';

/** Change handler of every advanced section: a partial draft plus the error keys it fixes. */
export type AdvancedChange = (patch: Partial<AdvancedDraft>, clear?: string[]) => void;

export interface AdvancedSectionProps {
  draft: AdvancedDraft;
  onChange: AdvancedChange;
  errors: AdvancedErrors;
  disabled?: boolean;
}

/**
 * A collapsible composer section. Closed by default so the composer stays as simple as
 * the basic form; the header shows how many settings inside differ from the defaults.
 */
export const ComposerDisclosure: React.FC<{
  title: string;
  description: string;
  /** Settings changed inside; shown as "n set" while closed. */
  count?: number;
  /** Forces the section open (e.g. it holds a validation error). */
  forceOpen?: boolean;
  children: React.ReactNode;
}> = ({ title, description, count = 0, forceOpen, children }) => {
  const [open, setOpen] = useState(false);
  const isOpen = open || !!forceOpen;
  const panelId = useId();
  const root = useRef<HTMLElement>(null);

  // Opening slides the content in a few px; closing is instant (exits stay faster).
  useGSAP(
    () => {
      if (!isOpen || !root.current || motion.reduced()) {
        return;
      }
      gsap.fromTo(
        gsap.utils.selector(root)('[data-disclosure-body]'),
        { autoAlpha: 0, y: -8 },
        { autoAlpha: 1, y: 0, duration: DUR.enter, ease: EASE.out, clearProps: 'transform' }
      );
    },
    { scope: root, dependencies: [isOpen] }
  );

  return (
    <section ref={root} className="px-5 py-4">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setOpen(!isOpen)}
        className="-mx-2 flex w-[calc(100%+1rem)] items-start justify-between gap-3 rounded-control px-2 py-1 text-left hover:bg-raised/60 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/20"
      >
        <span className="min-w-0">
          <span className="block text-sm font-bold text-ink">{title}</span>
          <span className="block text-xs text-ink-muted">{description}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2 pt-0.5">
          {count > 0 && (
            <span className="tabular rounded-full bg-primary-soft px-2 py-0.5 text-2xs font-semibold text-primary">
              {count} set
            </span>
          )}
          <RiArrowDownSLine
            size={18}
            aria-hidden
            className={cn(
              'text-ink-muted transition-transform duration-200',
              isOpen && 'rotate-180'
            )}
          />
        </span>
      </button>
      {isOpen && (
        <div id={panelId} data-disclosure-body className="mt-4 space-y-4">
          {children}
        </div>
      )}
    </section>
  );
};

let nextKey = 1;
const newKey = () => nextKey++;

/** Up to two action buttons: label, id reported back on click, optional URL. */
export const PushButtonsSection: React.FC<AdvancedSectionProps> = ({
  draft,
  onChange,
  errors,
  disabled,
}) => {
  const update = (key: number, field: 'title' | 'id' | 'url', value: string) =>
    onChange(
      { actions: draft.actions.map((a) => (a.key === key ? { ...a, [field]: value } : a)) },
      [`action-${key}-${field}`, 'actions']
    );

  return (
    <>
      {draft.actions.length === 0 && (
        <p className="text-xs text-ink-muted">
          No buttons. Clicking the notification opens the click action URL.
        </p>
      )}
      {draft.actions.map((a, i) => (
        <div key={a.key} className="rounded-panel border border-line p-3">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink-soft">Button {i + 1}</span>
            <IconButton
              label={`Remove button ${i + 1}`}
              size="sm"
              tone="danger"
              disabled={disabled}
              onClick={() =>
                onChange({ actions: draft.actions.filter((x) => x.key !== a.key) }, [
                  `action-${a.key}-title`,
                  `action-${a.key}-id`,
                  `action-${a.key}-url`,
                  'actions',
                ])
              }
            >
              <RiDeleteBinLine size={16} />
            </IconButton>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Label" error={errors[`action-${a.key}-title`]}>
              {(p) => (
                <Input
                  {...p}
                  value={a.title}
                  maxLength={40}
                  onChange={(e) => update(a.key, 'title', e.target.value)}
                  placeholder={i === 0 ? 'Reply' : 'Archive'}
                />
              )}
            </Field>
            <Field
              label="Action id"
              error={errors[`action-${a.key}-id`]}
              hint="Reported back when clicked."
            >
              {(p) => (
                <Input
                  {...p}
                  value={a.id}
                  maxLength={64}
                  onChange={(e) => update(a.key, 'id', e.target.value)}
                  placeholder={i === 0 ? 'reply' : 'archive'}
                  spellCheck={false}
                  className="font-mono text-xs"
                />
              )}
            </Field>
          </div>
          <Field
            label="Opens"
            aside="Optional"
            error={errors[`action-${a.key}-url`]}
            hint="Defaults to the click action URL."
            className="mt-3"
          >
            {(p) => (
              <Input
                {...p}
                type="url"
                inputMode="url"
                value={a.url}
                onChange={(e) => update(a.key, 'url', e.target.value)}
                placeholder="https://example.com/inbox"
              />
            )}
          </Field>
        </div>
      ))}
      {errors.actions && (
        <p className="text-xs font-medium text-bad" role="alert">
          {errors.actions}
        </p>
      )}
      {draft.actions.length < SdkLimits.MAX_ACTIONS && (
        <Button
          variant="secondary"
          size="sm"
          icon={<RiAddLine size={16} />}
          disabled={disabled}
          onClick={() =>
            onChange({ actions: [...draft.actions, { key: newKey(), title: '', id: '', url: '' }] })
          }
        >
          Add button
        </Button>
      )}
      <p className="text-xs text-ink-muted">
        Chrome and Edge on desktop and Android show buttons. Safari and Firefox ignore them.
      </p>
    </>
  );
};

/** Badge, tag + renotify, require interaction. */
export const PushDisplaySection: React.FC<AdvancedSectionProps> = ({
  draft,
  onChange,
  errors,
  disabled,
}) => (
  <>
    <Field
      label="Badge"
      aside="Optional"
      error={errors.badge}
      hint="Small monochrome icon in the Android status bar."
    >
      {(p) => (
        <Input
          {...p}
          type="url"
          inputMode="url"
          value={draft.badge}
          onChange={(e) => onChange({ badge: e.target.value }, ['badge'])}
          placeholder="https://example.com/badge.png"
        />
      )}
    </Field>
    <Field
      label="Tag"
      aside="Optional"
      hint="A newer notification with the same tag replaces the old one on the device."
    >
      {(p) => (
        <Input
          {...p}
          value={draft.tag}
          maxLength={128}
          onChange={(e) => onChange({ tag: e.target.value })}
          placeholder="order-A-1042"
          spellCheck={false}
          className="font-mono text-xs"
        />
      )}
    </Field>
    <Checkbox
      checked={draft.renotify}
      disabled={disabled || !draft.tag.trim()}
      onChange={(e) => onChange({ renotify: e.target.checked })}
      label="Alert again when replacing"
      description="Sound and vibrate even when it replaces a notification with the same tag."
    />
    <Checkbox
      checked={draft.requireInteraction}
      disabled={disabled}
      onChange={(e) => onChange({ requireInteraction: e.target.checked })}
      label="Keep on screen until the user acts"
      description="Desktop browsers keep it open instead of hiding it after a few seconds."
    />
  </>
);

/** TTL, urgency and collapse key. */
export const PushDeliveryOptionsSection: React.FC<AdvancedSectionProps> = ({
  draft,
  onChange,
  errors,
}) => (
  <>
    <div className="grid gap-3 sm:grid-cols-2">
      <Field
        label="Time to live"
        error={draft.ttl === 'custom' ? undefined : errors.ttl}
        hint="How long the push service keeps it for an offline device."
      >
        {(p) => (
          <Select
            {...p}
            value={draft.ttl}
            onChange={(e) => onChange({ ttl: e.target.value as TtlChoice }, ['ttl'])}
          >
            {TTL_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Urgency" hint="Low urgency saves battery on mobile.">
        {(p) => (
          <Select
            {...p}
            value={draft.urgency}
            onChange={(e) => onChange({ urgency: e.target.value as AdvancedDraft['urgency'] })}
          >
            {URGENCY_OPTIONS.map((o) => (
              <option key={o.value || 'default'} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </div>
    {draft.ttl === 'custom' && (
      <Field label="Seconds" error={errors.ttl} className="max-w-[14rem]">
        {(p) => (
          <Input
            {...p}
            type="number"
            min={0}
            max={SdkLimits.MAX_TTL_SECONDS}
            step={1}
            inputMode="numeric"
            value={draft.ttlCustom}
            onChange={(e) => onChange({ ttlCustom: e.target.value }, ['ttl'])}
            placeholder="7200"
            className="tabular"
          />
        )}
      </Field>
    )}
    {draft.urgency === 'high' && (
      <Callout tone="signal" title="High urgency skips your delivery rules">
        It ignores the app's quiet hours and frequency cap. Keep it for messages the user must see
        now.
      </Callout>
    )}
    <Field
      label="Collapse key"
      aside="Optional"
      error={errors.collapseKey}
      hint="While a device is offline, a newer push with the same key replaces this one."
    >
      {(p) => (
        <Input
          {...p}
          value={draft.collapseKey}
          maxLength={32}
          onChange={(e) => onChange({ collapseKey: e.target.value }, ['collapseKey'])}
          placeholder="score-update"
          spellCheck={false}
          className="font-mono text-xs"
        />
      )}
    </Field>
  </>
);

export { newKey as newAdvancedKey };
