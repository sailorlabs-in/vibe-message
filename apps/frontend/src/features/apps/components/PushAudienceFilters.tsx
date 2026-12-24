import React, { useState } from 'react';
import { RiAddLine, RiCheckLine, RiDeleteBinLine } from '@remixicon/react';
import { SdkLimits } from '@vibe-message/shared-constants';
import { useGetAppTopicsQuery } from '@/store/api';
import { Button, Field, IconButton, Input, Skeleton } from '@/components/ui';
import { cn } from '@/utils/cn';
import { newAdvancedKey, type AdvancedSectionProps } from './PushAdvanced';
import { isTopicName } from './PushAdvancedUtils';

/**
 * Topic and property filters. They narrow the audience chosen above: every filter
 * must match (any of the topics, every property).
 */
export const PushAudienceFilters: React.FC<AdvancedSectionProps & { appId: string }> = ({
  appId,
  draft,
  onChange,
  errors,
  disabled,
}) => {
  const { data: topics, isLoading, isError } = useGetAppTopicsQuery(appId);
  const [custom, setCustom] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

  const selected = new Set(draft.topics);
  const toggle = (topic: string) =>
    onChange(
      {
        topics: selected.has(topic)
          ? draft.topics.filter((t) => t !== topic)
          : [...draft.topics, topic],
      },
      ['topics']
    );

  const known = new Set((topics ?? []).map((t) => t.topic));
  // Typed topics that no device has yet still show as selected chips.
  const extra = draft.topics.filter((t) => !known.has(t));

  const addCustom = () => {
    const t = custom.trim();
    if (!t) {
      return;
    }
    if (!isTopicName(t)) {
      setCustomError('Use 1–64 letters, digits, _ . ~ % or -');
      return;
    }
    if (draft.topics.length >= SdkLimits.MAX_TOPICS_PER_REQUEST) {
      setCustomError(`Pick at most ${SdkLimits.MAX_TOPICS_PER_REQUEST} topics`);
      return;
    }
    if (!selected.has(t)) {
      onChange({ topics: [...draft.topics, t] }, ['topics']);
    }
    setCustom('');
    setCustomError(null);
  };

  const updateProp = (key: number, field: 'name' | 'value', value: string) =>
    onChange(
      { properties: draft.properties.map((p) => (p.key === key ? { ...p, [field]: value } : p)) },
      [`prop-${key}-${field}`, 'properties']
    );

  const chip = (topic: string, count?: number) => {
    const on = selected.has(topic);
    return (
      <button
        key={topic}
        type="button"
        aria-pressed={on}
        disabled={disabled}
        onClick={() => toggle(topic)}
        className={cn(
          'inline-flex h-7 max-w-full items-center gap-1.5 rounded-full border px-2.5 text-2xs font-semibold transition-colors duration-150 disabled:opacity-60',
          on
            ? 'border-primary bg-primary-soft text-primary'
            : 'border-line-strong bg-surface text-ink-soft hover:border-ink-muted hover:text-ink'
        )}
      >
        {on && <RiCheckLine size={13} aria-hidden />}
        <span className="truncate font-mono">{topic}</span>
        {count !== undefined && <span className="tabular font-normal opacity-70">{count}</span>}
      </button>
    );
  };

  return (
    <>
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-semibold text-ink">Topics</span>
          <span className="text-2xs text-ink-muted">Devices subscribed to any of them</span>
        </div>
        {isLoading ? (
          <Skeleton className="h-7 w-2/3" />
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {(topics ?? []).map((t) => chip(t.topic, t.deviceCount))}
            {extra.map((t) => chip(t))}
            {!topics?.length && !extra.length && (
              <p className="text-xs text-ink-muted">
                {isError
                  ? 'Topics could not be loaded. You can still type one below.'
                  : 'No device has subscribed to a topic yet. The SDK adds them with subscribeToTopic.'}
              </p>
            )}
          </div>
        )}
        <div className="flex max-w-sm items-start gap-2">
          <Field label="Add a topic" error={customError ?? errors.topics} className="flex-1">
            {(p) => (
              <Input
                {...p}
                value={custom}
                maxLength={64}
                onChange={(e) => {
                  setCustom(e.target.value);
                  setCustomError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustom();
                  }
                }}
                placeholder="news"
                spellCheck={false}
                className="h-9 font-mono text-xs"
              />
            )}
          </Field>
          <Button
            variant="secondary"
            size="sm"
            className="mt-7"
            disabled={disabled || !custom.trim()}
            onClick={addCustom}
          >
            Add
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-semibold text-ink">Properties</span>
          <span className="text-2xs text-ink-muted">Every row must match</span>
        </div>
        {draft.properties.map((p, i) => (
          <div key={p.key} className="flex items-start gap-2">
            <Field
              label={<span className="sr-only">Property {i + 1} name</span>}
              error={errors[`prop-${p.key}-name`]}
              className="flex-1"
            >
              {(f) => (
                <Input
                  {...f}
                  value={p.name}
                  maxLength={64}
                  onChange={(e) => updateProp(p.key, 'name', e.target.value)}
                  placeholder="plan"
                  spellCheck={false}
                  className="h-9 font-mono text-xs"
                />
              )}
            </Field>
            <span className="mt-1.5 text-sm text-ink-muted" aria-hidden>
              =
            </span>
            <Field
              label={<span className="sr-only">Property {i + 1} values</span>}
              error={errors[`prop-${p.key}-value`]}
              className="flex-[1.4]"
            >
              {(f) => (
                <Input
                  {...f}
                  value={p.value}
                  onChange={(e) => updateProp(p.key, 'value', e.target.value)}
                  placeholder="pro, team"
                  spellCheck={false}
                  className="h-9 font-mono text-xs"
                />
              )}
            </Field>
            <IconButton
              label={`Remove property filter ${i + 1}`}
              size="sm"
              tone="danger"
              disabled={disabled}
              className="mt-0.5"
              onClick={() =>
                onChange({ properties: draft.properties.filter((x) => x.key !== p.key) }, [
                  `prop-${p.key}-name`,
                  `prop-${p.key}-value`,
                  'properties',
                ])
              }
            >
              <RiDeleteBinLine size={16} />
            </IconButton>
          </div>
        ))}
        {errors.properties && (
          <p className="text-xs font-medium text-bad" role="alert">
            {errors.properties}
          </p>
        )}
        <Button
          variant="secondary"
          size="sm"
          icon={<RiAddLine size={16} />}
          disabled={disabled || draft.properties.length >= SdkLimits.MAX_PROPERTIES_PER_DEVICE}
          onClick={() =>
            onChange({
              properties: [...draft.properties, { key: newAdvancedKey(), name: '', value: '' }],
            })
          }
        >
          Add property filter
        </Button>
        <p className="text-xs text-ink-muted">
          Matches what your site sets with setProperties. Separate values with commas to match any
          of them.
        </p>
      </div>
    </>
  );
};
