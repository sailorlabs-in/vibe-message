import React from 'react';
import type { DevicePropertyValue } from '@/store/api';
import { cn } from '@/utils/cn';

/** Chips and key=value pairs shown before "+n more". */
const MAX_TOPICS = 4;
const MAX_PROPS = 3;

/** True while a device's mute is still in effect. */
export function isMuted(mutedUntil?: string | null, now = Date.now()): boolean {
  if (!mutedUntil) {
    return false;
  }
  const t = new Date(mutedUntil).getTime();
  return !Number.isNaN(t) && t > now;
}

/** A device's topics (chips) and properties (compact key=value), truncated with a count. */
export const SubscriberTraits: React.FC<{
  topics?: string[];
  properties?: Record<string, DevicePropertyValue>;
  /** Highlighted when the list is filtered by it. */
  activeTopic?: string;
}> = ({ topics = [], properties = {}, activeTopic }) => {
  const props = Object.entries(properties);
  if (!topics.length && !props.length) {
    return <span className="text-xs text-ink-muted">None</span>;
  }
  const shownTopics = topics.slice(0, MAX_TOPICS);
  const shownProps = props.slice(0, MAX_PROPS);
  const allText = [
    ...topics.map((t) => `#${t}`),
    ...props.map(([k, v]) => `${k}=${String(v)}`),
  ].join('\n');

  return (
    <div className="space-y-1" title={allText}>
      {topics.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {shownTopics.map((t) => (
            <span
              key={t}
              className={cn(
                'inline-flex h-5 max-w-[9rem] items-center truncate rounded-full px-2 font-mono text-2xs',
                t === activeTopic ? 'bg-primary-soft text-primary' : 'bg-raised text-ink-soft'
              )}
            >
              <span className="truncate">{t}</span>
            </span>
          ))}
          {topics.length > MAX_TOPICS && (
            <span className="tabular text-2xs text-ink-muted">
              +{topics.length - MAX_TOPICS} more
            </span>
          )}
        </div>
      )}
      {props.length > 0 && (
        <p className="truncate font-mono text-2xs text-ink-muted">
          {shownProps.map(([k, v], i) => (
            <React.Fragment key={k}>
              {i > 0 && ' '}
              <span className="text-ink-soft">{k}</span>={String(v)}
            </React.Fragment>
          ))}
          {props.length > MAX_PROPS && (
            <span className="tabular font-sans"> +{props.length - MAX_PROPS} more</span>
          )}
        </p>
      )}
    </div>
  );
};
