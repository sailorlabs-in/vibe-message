'use client';

import { gsap } from 'gsap';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/app/_lib/cn';
import type { PermissionState, ReceivedMessage, ReceivedVia } from '@/app/_lib/types';
import { NotificationCard } from './notification-card';

export interface DevicePanelProps {
  permission: PermissionState;
  isRegistered: boolean;
  hasEarlierSubscription: boolean;
  userId: string;
  inbox: ReceivedMessage[];
  onClearInbox: () => void;
}

const VIA_LABEL: Record<ReceivedVia, string> = {
  foreground: 'onMessage',
  background: 'onBackgroundMessage',
  silent: 'onSilentMessage',
};

const PERMISSION_LABEL: Record<PermissionState, string> = {
  checking: 'Checking',
  default: 'Not asked yet',
  granted: 'Allowed',
  denied: 'Blocked',
  unsupported: 'Not supported',
};

/** Rail-coloured status dot: green = ready, amber = waiting, red = blocked. */
function Dot({ tone }: { tone: 'ok' | 'signal' | 'bad' | 'off' }) {
  return (
    <span
      aria-hidden
      className={cn(
        'h-2 w-2 shrink-0 rounded-full',
        tone === 'ok' && 'bg-ok',
        tone === 'signal' && 'bg-signal',
        tone === 'bad' && 'bg-bad',
        tone === 'off' && 'bg-rail-muted/50'
      )}
    />
  );
}

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

const ago = (at: number, now: number) => {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 10) {
    return 'now';
  }
  if (s < 60) {
    return `${s}s ago`;
  }
  const m = Math.round(s / 60);
  return m < 60 ? `${m}m ago` : new Date(at).toLocaleTimeString();
};

/**
 * "This browser", drawn as a device: its live status, and every message the SDK handed to
 * the page. New messages drop in at the top.
 */
export function DevicePanel({
  permission,
  isRegistered,
  hasEarlierSubscription,
  userId,
  inbox,
  onClearInbox,
}: DevicePanelProps) {
  const root = useRef<HTMLElement>(null);
  const now = useNow(10_000);
  const latestId = inbox[0]?.id;

  useLayoutEffect(() => {
    if (latestId === undefined || !root.current) {
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const ctx = gsap.context(() => {
      gsap
        .timeline()
        .fromTo(
          '[data-newest]',
          { y: -26, opacity: 0, scale: 0.94 },
          { y: 0, opacity: 1, scale: 1, duration: 0.55, ease: 'back.out(1.6)' }
        )
        .fromTo(
          '[data-ring]',
          { opacity: 0.9, scale: 1 },
          { opacity: 0, scale: 1.04, duration: 0.8, ease: 'power2.out' },
          0
        );
    }, root);
    return () => ctx.revert();
  }, [latestId]);

  const permissionTone =
    permission === 'granted'
      ? 'ok'
      : permission === 'denied' || permission === 'unsupported'
        ? 'bad'
        : permission === 'default'
          ? 'signal'
          : 'off';

  return (
    <section
      ref={root}
      aria-labelledby="device-title"
      className="relative rounded-device bg-rail p-1.5 text-rail-fg shadow-pop"
    >
      <span
        data-ring
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-device opacity-0 ring-2 ring-signal"
      />
      <div className="rounded-[17px] border border-rail-line px-4 pb-4 pt-3.5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="device-title" className="text-sm font-bold text-rail-fg">
            This browser
          </h2>
          <span className="flex items-center gap-1.5 text-2xs font-semibold text-rail-muted">
            <Dot tone={isRegistered ? 'ok' : 'off'} />
            {isRegistered ? 'Listening' : 'Not listening'}
          </span>
        </div>

        <dl className="mt-3 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-rail-muted">Permission</dt>
            <dd className="flex items-center gap-1.5 font-medium">
              <Dot tone={permissionTone} />
              {PERMISSION_LABEL[permission]}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-rail-muted">Subscription</dt>
            <dd className="flex items-center gap-1.5 font-medium">
              <Dot tone={isRegistered ? 'ok' : hasEarlierSubscription ? 'signal' : 'off'} />
              {isRegistered ? 'Active' : hasEarlierSubscription ? 'From an earlier visit' : 'None'}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="shrink-0 text-rail-muted">User id</dt>
            <dd className="min-w-0 truncate font-mono text-2xs">{userId || '…'}</dd>
          </div>
        </dl>

        <div className="mt-4 border-t border-rail-line pt-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-rail-muted">Received on this page</h3>
            {inbox.length > 0 && (
              <button
                type="button"
                onClick={onClearInbox}
                className="rounded-control px-2 py-1 text-2xs font-semibold text-rail-muted transition-colors hover:bg-rail-hover hover:text-rail-fg"
              >
                Clear
              </button>
            )}
          </div>

          <div aria-live="polite" className="mt-2.5">
            {inbox.length === 0 ? (
              <div className="flex min-h-36 flex-col items-center justify-center rounded-[14px] border border-dashed border-rail-line px-4 py-6 text-center">
                <span className="relative mb-3 flex h-2.5 w-2.5">
                  {isRegistered && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-signal opacity-60" />
                  )}
                  <span
                    className={cn(
                      'relative inline-flex h-2.5 w-2.5 rounded-full',
                      isRegistered ? 'bg-signal' : 'bg-rail-muted/50'
                    )}
                  />
                </span>
                <p className="text-xs text-rail-fg">
                  {isRegistered ? 'Waiting for a push' : 'Nothing here yet'}
                </p>
                <p className="mt-1 max-w-56 text-2xs text-rail-muted">
                  {isRegistered
                    ? 'Send one in step 4 while this tab is visible and it lands here.'
                    : 'Register this browser in step 3 to start listening.'}
                </p>
              </div>
            ) : (
              <ol className="scrollbar-thin max-h-[22rem] space-y-3 overflow-y-auto overflow-x-clip px-0.5 pb-1 pt-0.5">
                {inbox.map((m, i) => (
                  <li key={m.id} data-newest={i === 0 ? '' : undefined}>
                    <NotificationCard
                      variant="mobile"
                      title={m.title}
                      body={m.via === 'silent' ? JSON.stringify(m.data ?? {}) : m.body}
                      icon={m.icon}
                      time={ago(m.at, now)}
                      unread={i === 0}
                    />
                    <p className="mt-1 px-1 text-2xs text-rail-muted">
                      via <code className="font-mono text-rail-fg/85">{VIA_LABEL[m.via]}</code>
                      {m.latencyMs !== undefined && (
                        <>, {(m.latencyMs / 1000).toFixed(1)} s after sending</>
                      )}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
