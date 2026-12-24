import React, { useEffect, useRef, useState } from 'react';
import {
  RiCheckLine,
  RiComputerLine,
  RiSmartphoneLine,
  RiTimeLine,
  RiEyeOffLine,
} from '@remixicon/react';
import { NotificationCard, Segmented } from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';

export type PushPreviewVariant = 'desktop' | 'mobile';

export interface PushPreviewContent {
  title: string;
  body?: string;
  icon?: string;
  image?: string;
  silent?: boolean;
  /** Custom data as typed, shown for data-only pushes. */
  data?: string;
  /** Action buttons (labels only), shown under the card. */
  actions?: Array<{ action: string; title: string }>;
}

export interface PushReceipt {
  /** Changes on every send so the moment replays. */
  id: number;
  kind: 'sent' | 'scheduled';
  /** Receipt text. A `{n}` token is replaced by `count`, which counts up from 0. */
  headline: string;
  /** Number shown in place of `{n}` (devices or users reached). */
  count?: number | null;
  detail?: string;
  /** What was sent: it flies into the "sent" stack while the form resets underneath. */
  snapshot: PushPreviewContent;
}

export interface PushPreviewProps {
  content: PushPreviewContent;
  appName: string;
  receipt?: PushReceipt | null;
  /** Called when the receipt has been shown long enough. */
  onReceiptDone?: () => void;
  className?: string;
}

const HOLD = 2.6;
/** The icon tile inside the live NotificationCard (card > row > icon). */
const ICON_TILE = '[data-live] [data-icon]';

/** Keeps the previous value of `value` across renders (undefined on the first render). */
function usePrevious<T>(value: T): T | undefined {
  const ref = useRef<T>();
  useEffect(() => {
    ref.current = value;
  }, [value]);
  return ref.current;
}

/**
 * Live preview of the notification being composed, on a desktop screen or a phone lock
 * screen. The card reacts while you type (a small nudge on title edits, an icon flip on
 * icon changes, a crossfade when the device or the push type changes). On send the card
 * flies along a short arc into the "sent" stack below, the stack bumps, and a receipt
 * counts the devices reached.
 */
export const PushPreview: React.FC<PushPreviewProps> = ({
  content,
  appName,
  receipt,
  onReceiptDone,
  className,
}) => {
  const [variant, setVariant] = useState<PushPreviewVariant>('desktop');
  const [dispatched, setDispatched] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  const prevTitle = usePrevious(content.title);
  const prevIcon = usePrevious(content.icon);
  const prevSilent = usePrevious(content.silent);
  const prevVariant = usePrevious(variant);

  // One more in the stack per send (the stack itself bumps when the card lands).
  const receiptId = receipt?.id;
  useEffect(() => {
    if (receiptId !== undefined) {
      setDispatched((n) => n + 1);
    }
  }, [receiptId]);

  // Typing reactions. Skipped on mount, during a receipt and with reduced motion.
  useGSAP(
    () => {
      if (!root.current || receipt || motion.reduced()) {
        return;
      }
      const q = gsap.utils.selector(root);

      if (prevVariant !== undefined && prevVariant !== variant) {
        gsap.fromTo(
          q('[data-frame]'),
          { autoAlpha: 0, scale: 0.97, y: 8 },
          { autoAlpha: 1, scale: 1, y: 0, duration: DUR.enter + 0.08, ease: EASE.out }
        );
        return;
      }

      if (prevSilent !== undefined && prevSilent !== content.silent) {
        gsap.fromTo(
          q('[data-live]'),
          { autoAlpha: 0, y: 10, scale: 0.98 },
          { autoAlpha: 1, y: 0, scale: 1, duration: DUR.enter, ease: EASE.out, overwrite: 'auto' }
        );
        return;
      }

      if (prevIcon !== undefined && prevIcon !== content.icon && !content.silent) {
        const tile = q(ICON_TILE);
        if (tile.length) {
          gsap.fromTo(
            tile,
            { rotationY: -100, scale: 0.75, transformPerspective: 400 },
            { rotationY: 0, scale: 1, duration: 0.42, ease: EASE.spring, overwrite: 'auto' }
          );
        }
      }

      if (prevTitle !== undefined && prevTitle !== content.title) {
        // Alternate the tilt so steady typing reads as a gentle wobble, not a lean.
        const tilt = content.title.length % 2 === 0 ? 0.7 : -0.7;
        gsap.fromTo(
          q('[data-live]'),
          { rotation: tilt, y: -3 },
          { rotation: 0, y: 0, duration: 0.45, ease: 'back.out(2.6)', overwrite: 'auto' }
        );
      }
    },
    { scope: root, dependencies: [content.title, content.icon, content.silent, variant] }
  );

  // Send moment: arc flight into the stack, stack bump, counting receipt, then the live card returns.
  useGSAP(
    () => {
      if (!receipt || !stage.current || !root.current) {
        return;
      }
      const q = gsap.utils.selector(root);
      const live = q('[data-live]');
      const ghost = q('[data-ghost]')[0] as HTMLElement | undefined;
      const note = q('[data-receipt]');
      const stack = q('[data-stack]')[0] as HTMLElement | undefined;
      const countEl = q('[data-count]')[0] as HTMLElement | undefined;
      const done = () => onReceiptDone?.();
      const total = receipt.count ?? 0;

      if (motion.reduced()) {
        gsap.set(live, { autoAlpha: 0 });
        gsap.set(ghost ?? [], { autoAlpha: 0 });
        gsap.set(note, { autoAlpha: 1 });
        gsap.delayedCall(HOLD, done);
        return;
      }

      // Distance from the ghost card's centre to the stack's centre.
      let dx = 0;
      let dy = 120;
      if (ghost && stack) {
        const g = ghost.getBoundingClientRect();
        const s = stack.getBoundingClientRect();
        dx = s.left + s.width / 2 - (g.left + g.width / 2);
        dy = s.top + s.height / 2 - (g.top + g.height / 2);
      }

      const tl = gsap.timeline({ onComplete: done });
      tl.set(live, { autoAlpha: 0 }).set(note, { autoAlpha: 0, y: 10 }).addLabel('launch');

      if (ghost) {
        tl.to(ghost, { y: -10, scale: 1.02, duration: 0.14, ease: 'power2.out' }, 'launch').to(
          ghost,
          {
            motionPath: {
              path: [
                { x: 0, y: -10 },
                { x: dx * 0.45, y: Math.min(dy, 0) - 70 },
                { x: dx, y: dy },
              ],
              curviness: 1.25,
            },
            scale: 0.07,
            rotation: 12,
            duration: 0.7,
            ease: 'power2.inOut',
          }
        );
        tl.to(ghost, { autoAlpha: 0, duration: 0.12, ease: 'none' }, '>-0.12');
      }

      tl.addLabel('land');
      if (stack) {
        tl.to(
          stack,
          {
            keyframes: [
              { scale: 1.28, y: -2, duration: 0.12, ease: 'power2.out' },
              { scale: 1, y: 0, duration: 0.42, ease: 'back.out(3)' },
            ],
          },
          'land-=0.04'
        );
      }

      tl.to(note, { autoAlpha: 1, y: 0, duration: DUR.enter, ease: EASE.out }, 'land-=0.2').fromTo(
        q('[data-receipt-icon]'),
        { scale: 0.4, rotation: -30 },
        { scale: 1, rotation: 0, duration: 0.5, ease: EASE.spring },
        '<'
      );

      if (countEl && total > 0) {
        const counter = { n: 0 };
        countEl.textContent = '0';
        tl.to(
          counter,
          {
            n: total,
            duration: Math.min(0.4 + total * 0.05, 1),
            ease: 'power2.out',
            onUpdate: () => {
              countEl.textContent = Math.round(counter.n).toLocaleString();
            },
          },
          '<0.1'
        );
      }

      tl.addLabel('return', `+=${HOLD}`)
        .to(note, { autoAlpha: 0, y: -6, duration: DUR.exit, ease: EASE.in }, 'return')
        .fromTo(
          live,
          { autoAlpha: 0, y: 12, scale: 0.97 },
          { autoAlpha: 1, y: 0, scale: 1, duration: DUR.enter + 0.06, ease: EASE.out },
          'return+=0.08'
        );
    },
    { scope: root, dependencies: [receipt?.id], revertOnUpdate: true }
  );

  const renderNotification = (c: PushPreviewContent) =>
    c.silent ? (
      <SilentPlaceholder data={c.data} dark={variant === 'mobile'} />
    ) : (
      <div>
        <NotificationCard
          variant={variant}
          title={c.title}
          body={c.body || (c.title ? undefined : 'This is how your message appears on a device.')}
          icon={c.icon}
          image={c.image && /^https?:\/\//i.test(c.image) ? c.image : undefined}
          appName={appName}
          time="now"
        />
        {c.actions && c.actions.length > 0 && (
          <PreviewActions actions={c.actions} dark={variant === 'mobile'} />
        )}
      </div>
    );

  const slot = (
    <div className="relative w-full">
      <div data-live>{renderNotification(content)}</div>
      {receipt && (
        <div
          data-ghost
          className="pointer-events-none absolute inset-x-0 top-0 z-10 will-change-transform"
          aria-hidden
        >
          {renderNotification(receipt.snapshot)}
        </div>
      )}
    </div>
  );

  const [before, after] = receipt ? splitCount(receipt.headline) : ['', ''];

  return (
    <div
      ref={root}
      // Clip box: the flying card never widens the page.
      className={cn('overflow-hidden rounded-panel border border-line bg-surface', className)}
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-ink">Preview</h3>
          <p className="text-2xs text-ink-muted">Updates as you type</p>
        </div>
        <Segmented
          label="Preview device"
          size="sm"
          value={variant}
          onChange={setVariant}
          options={[
            { value: 'desktop', label: 'Desktop', icon: <RiComputerLine size={14} /> },
            { value: 'mobile', label: 'Mobile', icon: <RiSmartphoneLine size={14} /> },
          ]}
        />
      </div>

      <div ref={stage} className="relative p-4">
        {variant === 'desktop' ? (
          // No overflow clip here: the sent card flies out of this frame into the stack.
          <div data-frame className="rounded-panel border border-line bg-canvas">
            <div className="flex h-7 items-center justify-between rounded-t-panel border-b border-line bg-raised/70 px-3">
              <div className="flex gap-1.5" aria-hidden>
                <span className="h-2 w-2 rounded-full bg-line-strong" />
                <span className="h-2 w-2 rounded-full bg-line-strong" />
                <span className="h-2 w-2 rounded-full bg-line-strong" />
              </div>
              <span className="tabular text-2xs font-semibold text-ink-muted">
                {new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
            <div className="flex min-h-[19rem] justify-end p-4">
              <div className="w-full max-w-[21rem]">{slot}</div>
            </div>
          </div>
        ) : (
          <div
            data-frame
            className="mx-auto w-full max-w-[17.5rem] rounded-device bg-rail p-2.5 shadow-notif"
          >
            <div className="flex min-h-[26rem] flex-col items-center rounded-[16px] border border-rail-line px-3 pb-6 pt-8">
              <div className="mb-1 h-1 w-14 rounded-full bg-rail-line" aria-hidden />
              <p className="tabular mt-4 text-4xl font-extrabold text-rail-fg">
                {new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
              </p>
              <p className="mb-6 text-xs text-rail-muted">
                {new Date().toLocaleDateString(undefined, {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                })}
              </p>
              {slot}
            </div>
          </div>
        )}

        {receipt && (
          <div
            data-receipt
            role="status"
            aria-live="polite"
            className="invisible absolute inset-0 z-20 flex items-center justify-center p-6 opacity-0"
          >
            <div className="flex max-w-xs items-start gap-3 rounded-panel border border-line bg-surface px-4 py-3 shadow-pop">
              <span
                data-receipt-icon
                className={cn(
                  'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                  receipt.kind === 'sent' ? 'bg-ok-soft text-ok' : 'bg-signal-soft text-signal-ink'
                )}
              >
                {receipt.kind === 'sent' ? <RiCheckLine size={18} /> : <RiTimeLine size={18} />}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">
                  {before}
                  {after !== null && (
                    <>
                      <span data-count className="tabular">
                        {(receipt.count ?? 0).toLocaleString()}
                      </span>
                      {after}
                    </>
                  )}
                </p>
                {receipt.detail && <p className="text-xs text-ink-muted">{receipt.detail}</p>}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5">
        <p className="tabular text-2xs text-ink-muted">
          {dispatched === 0
            ? 'Sent notifications land here'
            : `${dispatched} dispatched this session`}
        </p>
        <SentStack count={dispatched} />
      </div>
    </div>
  );
};

/** "Sent to {n} devices" → ["Sent to ", " devices"]; no token → [headline, null]. */
function splitCount(headline: string): [string, string | null] {
  const at = headline.indexOf('{n}');
  return at === -1 ? [headline, null] : [headline.slice(0, at), headline.slice(at + 3)];
}

/** Three tiny cards; one fills in per send (up to three). The flying card lands on it. */
const SentStack: React.FC<{ count: number }> = ({ count }) => (
  <div data-stack className="relative h-7 w-10 shrink-0" aria-hidden>
    {[2, 1, 0].map((layer) => {
      const filled = count > layer;
      return (
        <span
          key={layer}
          className={cn(
            'absolute left-0 right-0 h-4 rounded-[4px] border transition-colors duration-300',
            filled ? 'border-line-strong bg-surface shadow-notif' : 'border-dashed border-line'
          )}
          style={{ top: `${layer * 5}px`, transform: `translateX(${layer * 2}px)` }}
        >
          {filled && <span className="absolute left-1 top-1 h-1.5 w-1.5 rounded-full bg-primary" />}
        </span>
      );
    })}
  </div>
);

/** The notification's action buttons, the way Chrome lays them out under the banner. */
const PreviewActions: React.FC<{
  actions: Array<{ action: string; title: string }>;
  dark?: boolean;
}> = ({ actions, dark }) => (
  <div className="mt-1.5 flex gap-1.5" aria-label="Action buttons">
    {actions.map((a, i) => (
      <span
        key={`${a.action}-${i}`}
        className={cn(
          'flex h-8 min-w-0 flex-1 items-center justify-center truncate rounded-[9px] border px-3 text-xs font-semibold shadow-notif',
          dark ? 'border-rail-line bg-rail-hover text-rail-fg' : 'border-line bg-surface text-ink'
        )}
      >
        <span className="truncate">{a.title}</span>
      </span>
    ))}
  </div>
);

const SilentPlaceholder: React.FC<{ data?: string; dark?: boolean }> = ({ data, dark }) => (
  <div
    className={cn(
      'rounded-[12px] border border-dashed px-4 py-4 text-left',
      dark ? 'border-rail-line text-rail-muted' : 'border-line-strong text-ink-muted'
    )}
  >
    <p
      className={cn(
        'flex items-center gap-2 text-sm font-bold',
        dark ? 'text-rail-fg' : 'text-ink'
      )}
    >
      <RiEyeOffLine size={16} />
      Data-only push
    </p>
    <p className="mt-1 text-xs">
      Nothing appears on screen. Your service worker receives the payload and decides what to do.
    </p>
    {data?.trim() && (
      <pre
        className={cn(
          'mt-3 max-h-28 overflow-hidden whitespace-pre-wrap break-all rounded-control px-2.5 py-2 font-mono text-2xs',
          dark ? 'bg-rail-hover text-rail-fg' : 'bg-raised text-ink-soft'
        )}
      >
        {data.trim()}
      </pre>
    )}
  </div>
);
