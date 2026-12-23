import React, { useEffect, useRef, useState } from 'react';
import { RiCheckDoubleLine, RiCheckLine, RiSendPlane2Line } from '@remixicon/react';
import { NotificationCard } from '@/components/ui';
import { LogoMark } from '@/components/layout/Logo';
import { DUR, EASE, gsap, motion, useGSAP } from '@/lib/gsap';
import { cn } from '@/utils/cn';
import { HERO_SCENARIOS, scenarioCode, type TokenKind } from './heroScenarios';

/** Code colours. The code panel is always dark, like CodeBlock. */
const TOKEN_CLASS: Record<TokenKind, string> = {
  kw: 'text-[#c3a6ff]',
  fn: 'text-[#8fc1ff]',
  prop: 'text-[#dfe6f3]',
  str: 'text-[#ffd27a]',
  punc: 'text-[#8d9ab3]',
};

/** Runs the loop only while the scene is on screen and the tab is visible. */
function applyPlayState(
  t: gsap.core.Timeline | null,
  state: { inView: boolean; tabVisible: boolean }
) {
  if (!t) {
    return;
  }
  if (state.inView && state.tabVisible) {
    t.resume();
  } else {
    t.pause();
  }
}

/** How long the settled state stays on screen before the next scenario plays. */
const HOLD_SECONDS = 4.2;

/**
 * The landing hero's one orchestrated moment. A single timeline per scenario:
 * the call types out, Send presses, an amber signal runs down the wire through
 * Vibe Message and lands on a laptop and a phone, then the ticks turn green.
 *
 * Default CSS is the settled state, so reduced motion (and no JS) shows the final frame.
 */
export const DispatchScene: React.FC = () => {
  const root = useRef<HTMLDivElement>(null);
  const tl = useRef<gsap.core.Timeline | null>(null);
  const playable = useRef({ inView: true, tabVisible: true });
  const [index, setIndex] = useState(0);
  const scenario = HERO_SCENARIOS[index];
  const lines = scenarioCode(scenario);

  useGSAP(
    () => {
      if (motion.reduced()) {
        return;
      }
      const q = gsap.utils.selector(root);
      const fills = q('[data-fill]');

      const t = gsap.timeline({ paused: true, defaults: { ease: EASE.out } });
      t.set(q('[data-ch]'), { opacity: 0 })
        .set(fills, { opacity: 1 })
        .set(q('[data-fill="v"]'), { scaleY: 0 })
        .set(q('[data-fill="h"]'), { scaleX: 0 })
        .set(q('[data-card]'), { opacity: 0, y: -14, scale: 0.97 })
        .set(q('[data-tick="sent"], [data-tick="done"]'), { opacity: 0 })
        .set(q('[data-hub="ready"]'), { opacity: 1 })
        .set(q('[data-hub="queued"], [data-hub="done"]'), { opacity: 0 });

      // 1. The call types out.
      t.to(q('[data-ch]'), { opacity: 1, duration: 0.01, stagger: 0.011, ease: 'none' }, 0.3);

      // 2. Send presses.
      t.addLabel('send', '+=0.35')
        .to(q('[data-send]'), { scale: 0.92, duration: 0.1, ease: EASE.in }, 'send')
        .to(q('[data-send]'), { scale: 1, duration: 0.34, ease: EASE.spring }, 'send+=0.1');

      // 3. The signal runs down to Vibe Message, which queues it.
      t.to(
        q('[data-fill="v"][data-seg="stub"]'),
        {
          scaleY: 1,
          duration: 0.32,
          ease: 'power1.in',
        },
        'send+=0.12'
      )
        .to(q('[data-hub="ready"]'), { opacity: 0, duration: 0.12 }, '>-0.05')
        .to(q('[data-hub="queued"]'), { opacity: 1, duration: 0.16 }, '<')
        .addLabel('fanout', '+=0.25');

      // 4. It fans out along the bus to every device of the user.
      t.to(
        q('[data-fill="v"][data-seg="trunk"]'),
        {
          scaleY: 1,
          duration: 0.16,
          ease: 'none',
        },
        'fanout'
      )
        .to(q('[data-fill="h"]'), { scaleX: 1, duration: 0.26, ease: 'none' }, '>')
        .to(
          q('[data-fill="v"][data-seg="drop"]'),
          {
            scaleY: 1,
            duration: 0.16,
            ease: 'power1.out',
          },
          '>'
        );

      // 5. The notification lands; the push service has accepted it (sent).
      t.addLabel('land')
        .to(
          q('[data-card]'),
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.5,
            ease: 'back.out(1.5)',
            stagger: 0.12,
          },
          'land'
        )
        .to(q('[data-tick="sent"]'), { opacity: 1, duration: 0.2, stagger: 0.12 }, 'land+=0.1');

      // 6. The service worker reports back: delivered.
      t.addLabel('receipt', 'land+=0.9')
        .to(q('[data-tick="sent"]'), { opacity: 0, duration: DUR.exit, stagger: 0.18 }, 'receipt')
        .fromTo(
          q('[data-tick="done"]'),
          { opacity: 0, scale: 0.6 },
          { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(2.2)', stagger: 0.18 },
          'receipt'
        )
        .to(q('[data-hub="queued"]'), { opacity: 0, duration: 0.12 }, 'receipt+=0.3')
        .to(q('[data-hub="done"]'), { opacity: 1, duration: 0.2 }, '>')
        .to(fills, { opacity: 0, duration: 0.6, ease: 'power1.out' }, 'receipt+=0.2');

      // 7. Hold the settled frame, then move on to the next scenario.
      t.call(() => setIndex((i) => (i + 1) % HERO_SCENARIOS.length), [], `+=${HOLD_SECONDS}`);

      tl.current = t;
      applyPlayState(t, playable.current);
      return () => {
        tl.current = null;
      };
    },
    { scope: root, dependencies: [index], revertOnUpdate: true }
  );

  // Pause the loop when the scene is offscreen or the tab is hidden.
  useEffect(() => {
    const el = root.current;
    if (!el) {
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        playable.current.inView = entry.isIntersecting;
        applyPlayState(tl.current, playable.current);
      },
      { threshold: 0.15 }
    );
    io.observe(el);
    const onVisibility = () => {
      playable.current.tabVisible = document.visibilityState === 'visible';
      applyPlayState(tl.current, playable.current);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <div ref={root} aria-hidden className="relative mx-auto w-full max-w-[36rem] select-none">
      {/* Server code */}
      <div className="overflow-hidden rounded-panel border border-[#22304d] bg-[#0f1a30] text-[#dfe6f3] shadow-pop">
        <div className="flex h-9 items-center justify-between border-b border-[#22304d] px-3">
          <span className="text-xs font-semibold text-[#8d9ab3]">server.ts</span>
          <span className="text-2xs text-[#5f6d88]">Node.js</span>
        </div>
        <pre className="overflow-hidden px-3 py-3 font-mono text-[11px] leading-[1.7] sm:px-4 sm:text-xs">
          <code>
            {lines.map((line, li) => (
              <span key={`${scenario.key}-${li}`} className="block min-h-[1.7em]">
                {line.map(([text, kind], ti) => (
                  <span key={ti} className={TOKEN_CLASS[kind]}>
                    {Array.from(text).map((ch, ci) => (
                      <span key={ci} data-ch>
                        {ch}
                      </span>
                    ))}
                  </span>
                ))}
              </span>
            ))}
          </code>
        </pre>
        <div className="flex items-center justify-between gap-3 border-t border-[#22304d] py-2 pl-3 pr-2 sm:pl-4">
          <span className="truncate font-mono text-2xs text-[#8d9ab3]">POST /api/push/send</span>
          <span
            data-send
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-control bg-primary px-3 text-xs font-semibold text-primary-fg"
          >
            <RiSendPlane2Line size={14} />
            Send
          </span>
        </div>
      </div>

      {/* Wire: code -> Vibe Message */}
      <Wire seg="stub" className="mx-auto h-7" />

      {/* Hub */}
      <div className="mx-auto flex h-9 w-fit items-center gap-2 rounded-control border border-line-strong bg-surface pl-2 pr-3 text-xs font-semibold text-ink">
        <LogoMark size={18} />
        <span>Vibe Message</span>
        <span className="h-4 w-px bg-line" />
        <span className="grid [&>*]:col-start-1 [&>*]:row-start-1">
          <HubState state="ready" dot="bg-ink-muted" className="opacity-0">
            Ready
          </HubState>
          <HubState state="queued" dot="bg-signal" className="opacity-0">
            Queued
          </HubState>
          <HubState state="done" dot="bg-ok">
            Delivered to 2 devices
          </HubState>
        </span>
      </div>

      {/* Wire: Vibe Message -> bus -> devices */}
      <div className="relative h-8 sm:h-4">
        <div className="absolute inset-y-0 left-1/2 -ml-px">
          <Wire seg="trunk" className="h-full" />
        </div>
        <div className="absolute left-1/4 right-1/4 top-4 hidden h-px bg-line-strong sm:block">
          <span
            data-fill="h"
            className="absolute inset-y-0 left-0 w-1/2 origin-right bg-signal opacity-0"
          />
          <span
            data-fill="h"
            className="absolute inset-y-0 right-0 w-1/2 origin-left bg-signal opacity-0"
          />
        </div>
      </div>

      <div className="grid sm:grid-cols-2">
        <div className="hidden flex-col items-center px-2 sm:flex">
          <Wire seg="drop" className="h-3" />
          <Laptop
            card={
              <NotificationCard
                variant="desktop"
                appName={scenario.app}
                title={scenario.title}
                body={scenario.body}
                icon={scenario.icon}
                className="!shadow-pop"
              />
            }
          />
          <Receipt label="Chrome on macOS" />
        </div>
        <div className="flex flex-col items-center px-2">
          <Wire seg="drop" className="h-3" />
          <Phone
            card={
              <NotificationCard
                variant="mobile"
                appName={scenario.app}
                title={scenario.title}
                body={scenario.body}
                icon={scenario.icon}
              />
            }
          />
          <Receipt label="Safari on iOS" />
        </div>
      </div>
    </div>
  );
};

const Wire: React.FC<{ seg: 'stub' | 'trunk' | 'drop'; className?: string }> = ({
  seg,
  className,
}) => (
  <div className={cn('relative w-px bg-line-strong', className)}>
    <span
      data-fill="v"
      data-seg={seg}
      className="absolute inset-0 origin-top bg-signal opacity-0"
    />
  </div>
);

const HubState: React.FC<{
  state: string;
  dot: string;
  className?: string;
  children: React.ReactNode;
}> = ({ state, dot, className, children }) => (
  <span data-hub={state} className={cn('inline-flex items-center gap-1.5', className)}>
    <span className={cn('h-1.5 w-1.5 rounded-full', dot)} />
    <span className="whitespace-nowrap text-ink-soft">{children}</span>
  </span>
);

const Receipt: React.FC<{ label: string }> = ({ label }) => (
  <div className="mt-3 flex items-center gap-2 text-2xs font-semibold">
    <span className="text-ink-muted">{label}</span>
    <span className="grid [&>*]:col-start-1 [&>*]:row-start-1">
      <span data-tick="sent" className="inline-flex items-center gap-1 text-signal-ink opacity-0">
        <RiCheckLine size={14} />
        Sent
      </span>
      <span data-tick="done" className="inline-flex items-center gap-1 text-ok">
        <RiCheckDoubleLine size={14} />
        Delivered
      </span>
    </span>
  </div>
);

/** Laptop frame with a browser window and the notification banner top-right. */
const Laptop: React.FC<{ card: React.ReactNode }> = ({ card }) => (
  <div className="w-full max-w-[18.5rem]">
    <div className="rounded-t-[12px] bg-[#1c2740] p-[6px] pb-0">
      <div className="relative aspect-[16/10] overflow-hidden rounded-t-[5px] bg-[#e7ebf2]">
        <div className="absolute inset-x-3 bottom-0 top-3 rounded-t-[6px] bg-white/80">
          <div className="flex h-4 items-center gap-1 border-b border-[#d7dde8] px-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#c4ccda]" />
            <span className="h-1.5 w-1.5 rounded-full bg-[#c4ccda]" />
            <span className="ml-2 h-1.5 w-20 rounded-full bg-[#dfe4ec]" />
          </div>
          <div className="space-y-1.5 p-3">
            <span className="block h-2 w-2/5 rounded-full bg-[#cfd6e2]" />
            <span className="block h-1.5 w-4/5 rounded-full bg-[#e1e6ee]" />
            <span className="block h-1.5 w-3/5 rounded-full bg-[#e1e6ee]" />
          </div>
        </div>
        <div data-card className="absolute right-2 top-2 w-[82%] origin-top-right">
          {card}
        </div>
      </div>
    </div>
    <div className="-mx-3 h-2.5 rounded-b-[10px] bg-[#2a3654]" />
  </div>
);

/** Phone frame showing the lock screen. */
const Phone: React.FC<{ card: React.ReactNode }> = ({ card }) => (
  <div className="w-full max-w-[14.5rem] rounded-device bg-[#1c2740] p-[6px]">
    <div className="relative h-[15.5rem] overflow-hidden rounded-[17px] bg-[#13203a] px-2.5 pt-3">
      <div className="mx-auto h-4 w-16 rounded-full bg-black/40" />
      <p className="mt-3 text-center text-4xl font-bold tabular text-white/90">9:41</p>
      <p className="text-center text-2xs text-white/55">Monday 4 January</p>
      <div data-card className="mt-4 origin-top">
        {card}
      </div>
    </div>
  </div>
);
