'use client';

import { gsap } from 'gsap';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/app/_lib/cn';
import { sendSnippet } from '@/app/_lib/snippets';
import { DEMO_TOPICS } from '@/app/_lib/topics';
import type { DemoConfig, DemoUrgency, SendExtras, SendResult, SendTarget } from '@/app/_lib/types';
import { Badge } from './badge';
import { Button } from './button';
import { ErrorCallout } from './callout';
import { CodeBlock } from './code-block';
import { CopyButton } from './copy-button';
import { Field } from './field';
import { IconSend } from './icons';
import { NotificationCard } from './notification-card';
import { Step, type StepState } from './step';

export interface SendStepProps {
  config: DemoConfig;
  isRegistered: boolean;
  sending: SendTarget | null;
  lastSend: SendResult | null;
  error?: string;
  onSend: (target: SendTarget, title: string, body: string, extras: SendExtras) => void;
}

const selectClass =
  'h-10 w-full min-w-0 rounded-control border border-line-strong bg-surface px-3 text-sm text-ink ' +
  'transition-[border-color,box-shadow] duration-150 hover:border-ink-muted focus:border-primary ' +
  'focus:outline-none focus:ring-3 focus:ring-primary/20';

const URGENCIES: { value: DemoUrgency; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High (skips quiet hours)' },
];

/** SDK 1.2 options: topic targeting, action buttons and urgency. */
function SendOptions({
  extras,
  onChange,
}: {
  extras: SendExtras;
  onChange: (patch: Partial<SendExtras>) => void;
}) {
  return (
    <fieldset className="min-w-0 rounded-panel border border-line p-3.5">
      <legend className="px-1 text-xs font-semibold text-ink">SDK 1.2 options</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="min-w-0">
          <span className="mb-1.5 block text-xs font-semibold text-ink">Only if following</span>
          <select
            value={extras.topic}
            onChange={(e) => onChange({ topic: e.target.value })}
            className={selectClass}
          >
            <option value="">Any topic (off)</option>
            {DEMO_TOPICS.map((t) => (
              <option key={t.topic} value={t.topic}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0">
          <span className="mb-1.5 block text-xs font-semibold text-ink">Urgency</span>
          <select
            value={extras.urgency}
            onChange={(e) => onChange({ urgency: e.target.value as DemoUrgency })}
            className={selectClass}
          >
            {URGENCIES.map((u) => (
              <option key={u.value} value={u.value}>
                {u.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={extras.withActions}
          onChange={(e) => onChange({ withActions: e.target.checked })}
          className="h-4 w-4 accent-[rgb(var(--c-primary))]"
        />
        Add two action buttons (Open demo, Later)
      </label>
      <p className="mt-2 text-2xs text-ink-muted">
        A topic filter combines with the user id: the push only reaches that user&apos;s devices
        that follow the topic (set them in step 5). Buttons show in the system notification, so
        switch to another tab before it arrives, then watch the click log.
      </p>
    </fieldset>
  );
}

interface Draft {
  title: string;
  body: string;
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const formatSeconds = (ms: number) => `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`;

function TargetOption({
  value,
  checked,
  onChange,
  title,
  userId,
}: {
  value: SendTarget;
  checked: boolean;
  onChange: (v: SendTarget) => void;
  title: string;
  userId: string;
}) {
  return (
    <label
      className={cn(
        'relative flex min-w-0 flex-1 cursor-pointer flex-col rounded-control border px-3 py-2 transition-colors duration-150',
        'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary',
        checked
          ? 'border-primary bg-primary-soft'
          : 'border-line-strong bg-surface hover:border-ink-muted'
      )}
    >
      <input
        type="radio"
        name="send-target"
        value={value}
        checked={checked}
        onChange={() => onChange(value)}
        className="sr-only"
      />
      <span className={cn('text-sm font-semibold', checked ? 'text-primary' : 'text-ink')}>
        {title}
      </span>
      <span className="truncate font-mono text-2xs text-ink-muted">{userId || '…'}</span>
    </label>
  );
}

function SendOutcome({ result }: { result: SendResult }) {
  const self = result.target === 'self';
  return (
    <div className="animate-rise rounded-panel border border-line bg-surface p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        {self ? (
          result.deliveredInMs !== undefined ? (
            <Badge tone="ok" dot key="delivered" className="animate-pop">
              Received here in {formatSeconds(result.deliveredInMs)}
            </Badge>
          ) : (
            <Badge tone="signal" dot live>
              On its way
            </Badge>
          )
        ) : (
          <Badge tone="ok" dot>
            Sent
          </Badge>
        )}
        <span className="min-w-0 truncate text-sm text-ink">
          &ldquo;{result.title}&rdquo; to <span className="font-mono text-xs">{result.to}</span>
        </span>
      </div>
      <p className="mt-2 text-2xs text-ink-muted">
        {self
          ? result.deliveredInMs !== undefined
            ? 'The service worker passed it to onMessage because this tab is visible, and reported it as delivered.'
            : 'With this tab visible it lands in the panel on the right. In the background it shows as a system notification.'
          : `It shows in ${result.to}'s browser if that user id has a registered device.`}
      </p>
      {result.notificationId && (
        <div className="mt-2 flex min-w-0 items-center gap-1 text-2xs text-ink-muted">
          <span className="shrink-0">Notification id</span>
          <code className="truncate font-mono text-ink-soft">{result.notificationId}</code>
          <CopyButton
            value={result.notificationId}
            label="Copy notification id"
            className="h-6 w-6 text-ink-muted hover:bg-raised hover:text-ink"
          />
        </div>
      )}
    </div>
  );
}

export function SendStep({
  config,
  isRegistered,
  sending,
  lastSend,
  error,
  onSend,
}: SendStepProps) {
  const [target, setTarget] = useState<SendTarget>('self');
  const [drafts, setDrafts] = useState<Record<SendTarget, Draft>>({
    self: { title: '', body: '' },
    other: { title: '', body: '' },
  });
  const [extras, setExtras] = useState<SendExtras>({
    topic: '',
    withActions: false,
    urgency: 'normal',
  });
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = previewRef.current;
    return () => {
      if (el) {
        gsap.killTweensOf(el);
      }
    };
  }, []);

  const draft = drafts[target];
  const setDraft = (patch: Partial<Draft>) =>
    setDrafts((prev) => ({ ...prev, [target]: { ...prev[target], ...patch } }));

  const placeholderTitle =
    target === 'self' ? 'Test Notification' : 'Notification from Another User';
  const placeholderBody =
    target === 'self'
      ? 'This is a test notification sent to yourself!'
      : `${config.userId} sent you a notification!`;

  const blockedBySelf = target === 'self' && !isRegistered;
  const state: StepState = error
    ? 'blocked'
    : lastSend && (lastSend.target === 'other' || lastSend.deliveredInMs !== undefined)
      ? 'done'
      : isRegistered
        ? 'active'
        : 'todo';

  /** The preview lifts away as the push leaves, then a fresh draft settles back in. */
  const launch = () => {
    const el = previewRef.current;
    if (el && !reducedMotion()) {
      gsap.killTweensOf(el);
      gsap
        .timeline()
        .to(el, { y: -16, opacity: 0, scale: 0.97, duration: 0.2, ease: 'power2.in' })
        .fromTo(
          el,
          { y: 10, opacity: 0, scale: 1 },
          { y: 0, opacity: 1, duration: 0.45, ease: 'power3.out', delay: 0.2 }
        );
    }
    onSend(target, draft.title, draft.body, extras);
  };

  return (
    <Step
      number={4}
      id="send"
      title="Send a notification"
      state={state}
      status={
        error ? (
          <Badge tone="bad" dot>
            Failed
          </Badge>
        ) : sending ? (
          <Badge tone="signal" dot live>
            Sending
          </Badge>
        ) : lastSend ? (
          <Badge tone="ok" dot>
            Sent
          </Badge>
        ) : (
          <Badge>Ready when you are</Badge>
        )
      }
      description={
        <p>
          The server SDK encrypts the payload with the secret key and posts it to the gateway, which
          queues one delivery per device of that user.
        </p>
      }
      code={
        <CodeBlock
          title="server.ts"
          code={sendSnippet(config, target, draft.title, draft.body, extras)}
        />
      }
    >
      <fieldset className="min-w-0">
        <legend className="mb-1.5 text-xs font-semibold text-ink">Send to</legend>
        <div className="flex flex-col gap-2 min-[420px]:flex-row">
          <TargetOption
            value="self"
            checked={target === 'self'}
            onChange={setTarget}
            title="This browser"
            userId={config.userId}
          />
          <TargetOption
            value="other"
            checked={target === 'other'}
            onChange={setTarget}
            title="Another user"
            userId={config.otherUserId}
          />
        </div>
      </fieldset>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Field
            label="Title"
            value={draft.title}
            onValueChange={(v) => setDraft({ title: v })}
            placeholder={placeholderTitle}
            maxLength={120}
          />
          <Field
            label="Body"
            value={draft.body}
            onValueChange={(v) => setDraft({ body: v })}
            placeholder={placeholderBody}
            maxLength={240}
          />
        </div>
        <div className="min-w-0">
          <p className="mb-1.5 text-xs font-semibold text-ink">Preview</p>
          <div ref={previewRef}>
            <NotificationCard
              title={draft.title || placeholderTitle}
              body={draft.body || placeholderBody}
              icon="/demo-app/icon.png"
            />
            {extras.withActions && (
              <div className="mt-1.5 grid grid-cols-2 gap-1.5" aria-label="Action buttons">
                {['Open demo', 'Later'].map((label) => (
                  <span
                    key={label}
                    className="rounded-control border border-line bg-surface px-2 py-1.5 text-center text-xs font-semibold text-primary"
                  >
                    {label}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <SendOptions extras={extras} onChange={(patch) => setExtras((p) => ({ ...p, ...patch }))} />

      <div className="flex flex-wrap items-center gap-3">
        <Button
          icon={<IconSend />}
          onClick={launch}
          loading={sending === target}
          disabled={blockedBySelf || sending !== null}
        >
          Send notification
        </Button>
        {blockedBySelf && (
          <p className="text-xs text-ink-muted">Register this browser in step 3 first.</p>
        )}
      </div>

      {error && <ErrorCallout message={error} step="send" />}
      {lastSend && !error && <SendOutcome key={lastSend.at} result={lastSend} />}
    </Step>
  );
}
