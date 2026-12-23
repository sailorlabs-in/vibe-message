import React, { useRef, useState } from 'react';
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
}

export interface PushReceipt {
  /** Changes on every send so the moment replays. */
  id: number;
  kind: 'sent' | 'scheduled';
  headline: string;
  detail?: string;
  /** What was sent: it lifts off while the form resets underneath. */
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

/**
 * Live preview of the notification being composed, on a desktop screen or a phone lock
 * screen. Owns the composer's one celebratory moment: on send, the card lifts off and a
 * receipt takes its place.
 */
export const PushPreview: React.FC<PushPreviewProps> = ({
  content,
  appName,
  receipt,
  onReceiptDone,
  className,
}) => {
  const [variant, setVariant] = useState<PushPreviewVariant>('desktop');
  const stage = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!receipt || !stage.current) {
        return;
      }
      const live = stage.current.querySelector('[data-live]');
      const ghost = stage.current.querySelector('[data-ghost]');
      const note = stage.current.querySelector('[data-receipt]');
      const done = () => onReceiptDone?.();

      if (motion.reduced()) {
        gsap.set(live, { autoAlpha: 0 });
        gsap.set(ghost, { autoAlpha: 0 });
        gsap.set(note, { autoAlpha: 1 });
        gsap.delayedCall(HOLD, done);
        return;
      }

      const tl = gsap.timeline({ onComplete: done });
      tl.set(live, { autoAlpha: 0 })
        .set(note, { autoAlpha: 0, y: 10 })
        .addLabel('launch')
        .to(ghost, { y: -64, autoAlpha: 0, scale: 0.97, duration: 0.46, ease: 'power3.in' })
        .to(note, { autoAlpha: 1, y: 0, duration: DUR.enter, ease: EASE.out }, 'launch+=0.3')
        .addLabel('return', `+=${HOLD}`)
        .to(note, { autoAlpha: 0, y: -6, duration: DUR.exit, ease: EASE.in }, 'return')
        .fromTo(
          live,
          { autoAlpha: 0, y: 8 },
          { autoAlpha: 1, y: 0, duration: DUR.enter, ease: EASE.out },
          'return+=0.08'
        );
    },
    { scope: stage, dependencies: [receipt?.id], revertOnUpdate: true }
  );

  const renderNotification = (c: PushPreviewContent) =>
    c.silent ? (
      <SilentPlaceholder data={c.data} dark={variant === 'mobile'} />
    ) : (
      <NotificationCard
        variant={variant}
        title={c.title}
        body={c.body || (c.title ? undefined : 'This is how your message appears on a device.')}
        icon={c.icon}
        image={c.image && /^https?:\/\//i.test(c.image) ? c.image : undefined}
        appName={appName}
        time="now"
      />
    );

  const slot = (
    <div className="relative w-full">
      <div data-live>{renderNotification(content)}</div>
      {receipt && (
        <div data-ghost className="pointer-events-none absolute inset-x-0 top-0" aria-hidden>
          {renderNotification(receipt.snapshot)}
        </div>
      )}
    </div>
  );

  return (
    <div className={cn('rounded-panel border border-line bg-surface', className)}>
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
          <div className="overflow-hidden rounded-panel border border-line bg-canvas">
            <div className="flex h-7 items-center justify-between border-b border-line bg-raised/70 px-3">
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
          <div className="mx-auto w-full max-w-[17.5rem] rounded-device bg-rail p-2.5 shadow-notif">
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
            className="invisible absolute inset-0 flex items-center justify-center p-6 opacity-0"
          >
            <div className="flex max-w-xs items-start gap-3 rounded-panel border border-line bg-surface px-4 py-3 shadow-pop">
              <span
                className={cn(
                  'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                  receipt.kind === 'sent' ? 'bg-ok-soft text-ok' : 'bg-signal-soft text-signal-ink'
                )}
              >
                {receipt.kind === 'sent' ? <RiCheckLine size={18} /> : <RiTimeLine size={18} />}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">{receipt.headline}</p>
                {receipt.detail && <p className="text-xs text-ink-muted">{receipt.detail}</p>}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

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
