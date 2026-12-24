'use client';

import { cn } from '@/app/_lib/cn';
import { preferencesSnippet } from '@/app/_lib/snippets';
import { DEMO_TOPICS, PAUSE_HOURS } from '@/app/_lib/topics';
import type { ClickEntry } from '@/app/_lib/types';
import { Badge } from './badge';
import { Button } from './button';
import { Callout, ErrorCallout } from './callout';
import { CodeBlock } from './code-block';
import { Step, type StepState } from './step';

export interface PreferencesStepProps {
  isRegistered: boolean;
  /** Topics of this device; null while unknown (not registered, or the gateway lacks topics). */
  topics: string[] | null;
  mutedUntil: string | null;
  busy: string | null;
  clicks: ClickEntry[];
  sdkToasts: boolean;
  toastsNeedReRegister: boolean;
  error?: string;
  onToggleTopic: (topic: string, on: boolean) => void;
  onPause: (hours: number | null) => void;
  onReloadTopics: () => void;
  onToggleToasts: (on: boolean) => void;
  onClearClicks: () => void;
}

const timeOf = (iso: string) =>
  new Date(iso).toLocaleString([], {
    hour: '2-digit',
    minute: '2-digit',
    day: 'numeric',
    month: 'short',
  });

/** A labelled on/off switch (a checkbox styled as a track). */
function Toggle({
  checked,
  disabled,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start justify-between gap-3 py-2.5',
        disabled && 'cursor-not-allowed opacity-60'
      )}
    >
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {description && <span className="block text-2xs text-ink-muted">{description}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className={cn(
          'relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors duration-150',
          'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary',
          checked ? 'bg-primary' : 'bg-line-strong'
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-150',
            checked ? 'translate-x-[1.125rem]' : 'translate-x-0.5'
          )}
        />
      </span>
    </label>
  );
}

function ClickLog({ clicks, onClear }: { clicks: ClickEntry[]; onClear: () => void }) {
  return (
    <div className="min-w-0 rounded-panel border border-line bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2">
        <p className="text-xs font-semibold text-ink">onNotificationClick</p>
        {clicks.length > 0 && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            Clear
          </Button>
        )}
      </div>
      {clicks.length === 0 ? (
        <p className="px-3.5 py-3 text-xs text-ink-muted">
          No clicks yet. Send a push while this tab is in the background, then click it or one of
          its buttons.
        </p>
      ) : (
        <ul className="divide-y divide-line" aria-live="polite">
          {clicks.map((c) => (
            <li key={c.id} className="animate-rise px-3.5 py-2 text-xs">
              <div className="flex items-center gap-2">
                <Badge tone={c.action ? 'signal' : 'neutral'}>
                  {c.action ? `button: ${c.action}` : 'notification'}
                </Badge>
                <span className="min-w-0 truncate font-semibold text-ink">{c.title}</span>
                <span className="ml-auto shrink-0 text-2xs text-ink-muted">
                  {new Date(c.at).toLocaleTimeString([], { hour12: false })}
                </span>
              </div>
              <p className="mt-1 truncate font-mono text-2xs text-ink-muted">{c.url}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Step 5 (SDK 1.2): topics, pause, foreground toasts and the click log. */
export function PreferencesStep({
  isRegistered,
  topics,
  mutedUntil,
  busy,
  clicks,
  sdkToasts,
  toastsNeedReRegister,
  error,
  onToggleTopic,
  onPause,
  onReloadTopics,
  onToggleToasts,
  onClearClicks,
}: PreferencesStepProps) {
  const muted = mutedUntil !== null && new Date(mutedUntil).getTime() > Date.now();
  const state: StepState = error
    ? 'blocked'
    : !isRegistered
      ? 'todo'
      : topics !== null && (topics.length > 0 || clicks.length > 0)
        ? 'done'
        : 'active';

  return (
    <Step
      number={5}
      id="preferences"
      title="Preferences and clicks"
      state={state}
      last
      status={
        muted ? (
          <Badge tone="signal" dot>
            Paused until {mutedUntil ? timeOf(mutedUntil) : ''}
          </Badge>
        ) : isRegistered ? (
          <Badge tone="ok" dot>
            Receiving
          </Badge>
        ) : (
          <Badge>Register first</Badge>
        )
      }
      description={
        <p>
          New in SDK 1.2. Topics let your server send to readers who opted in; pausing mutes this
          device without taking away the permission; clicks on the notification and its buttons come
          back to the page.
        </p>
      }
      code={<CodeBlock title="preferences.ts" code={preferencesSnippet()} />}
    >
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <fieldset className="min-w-0 rounded-panel border border-line px-3.5 py-1.5">
            <legend className="px-1 text-xs font-semibold text-ink">Topics</legend>
            <div className="divide-y divide-line">
              {DEMO_TOPICS.map((t) => (
                <Toggle
                  key={t.topic}
                  label={t.label}
                  description={t.description}
                  checked={topics?.includes(t.topic) ?? false}
                  disabled={!isRegistered || topics === null || busy !== null}
                  onChange={(on) => onToggleTopic(t.topic, on)}
                />
              ))}
            </div>
            {isRegistered && topics === null && (
              <div className="pb-2">
                <Button variant="ghost" size="sm" onClick={onReloadTopics}>
                  Load topics
                </Button>
              </div>
            )}
          </fieldset>

          <div className="min-w-0">
            <p className="mb-1.5 text-xs font-semibold text-ink">Pause notifications</p>
            <div className="flex flex-wrap gap-2">
              {PAUSE_HOURS.map((h) => (
                <Button
                  key={h}
                  variant="secondary"
                  size="sm"
                  onClick={() => onPause(h)}
                  loading={busy === `pause-${h}`}
                  disabled={!isRegistered || busy !== null}
                >
                  {h} h
                </Button>
              ))}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onPause(null)}
                loading={busy === 'resume'}
                disabled={!isRegistered || busy !== null || !muted}
              >
                Resume
              </Button>
            </div>
            <p className="mt-1.5 text-2xs text-ink-muted">
              While paused, pushes to this device are logged as skipped (DEVICE_MUTED).
            </p>
          </div>

          <div className="min-w-0 rounded-panel border border-line px-3.5 py-1">
            <Toggle
              label="SDK foreground toasts"
              description="Let the SDK show pushes that arrive while this tab is visible (foregroundToasts), instead of the page's own toast."
              checked={sdkToasts}
              onChange={onToggleToasts}
            />
          </div>
          {toastsNeedReRegister && (
            <Callout title="Register again to apply">
              <p>
                The toast option is set when the client is created. Use &ldquo;Register again&rdquo;
                in step 3.
              </p>
            </Callout>
          )}
        </div>

        <ClickLog clicks={clicks} onClear={onClearClicks} />
      </div>

      {error && <ErrorCallout message={error} step="prefs" />}
    </Step>
  );
}
