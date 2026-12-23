import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { useSystem } from '@/context/SystemContext';
import { LoadingBlock, NotificationCard } from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { Logo } from './Logo';
import { ThemeSwitcher } from './ThemeSwitcher';

/**
 * Sign-in, sign-up, password and verification screens: the form on the left, a quiet
 * ink panel on the right showing what the product delivers. The panel hides below `lg`.
 *
 * The screens are lazy routes; the Suspense boundary here keeps the logo and the panel
 * on screen (and the panel's animation running) while the next form loads.
 */
export const AuthLayout: React.FC = () => {
  const { isSelfHosted } = useSystem();
  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      {/* overflow-x-clip: screens slide in sideways; never widen the page while they do. */}
      <div className="flex min-w-0 flex-col overflow-x-clip px-4 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link to={isSelfHosted ? '/login' : '/'} aria-label="Vibe Message home">
            <Logo />
          </Link>
          <ThemeSwitcher />
        </div>
        <main id="main" className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">
            <Suspense fallback={<LoadingBlock size="sm" label="Loading" />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>

      <aside aria-hidden className="relative hidden overflow-hidden bg-rail lg:block">
        <div className="absolute inset-0 flex flex-col justify-center px-14">
          <NotificationStack />
          <p className="mt-12 max-w-sm text-lg font-semibold leading-snug text-rail-fg">
            Send web push to every browser your users trust, from one API call.
          </p>
          <p className="mt-2 max-w-sm text-sm text-rail-muted">
            VAPID keys, delivery receipts, schedules and drip campaigns included.
          </p>
        </div>
      </aside>
    </div>
  );
};

// ── Live notification stack ──────────────────────────────────────────────────

interface SampleNotification {
  appName: string;
  icon: string;
  title: string;
  body: string;
}

const SAMPLES: SampleNotification[] = [
  {
    appName: 'Acme Store',
    icon: 'solar:box-bold',
    title: 'Your order is on its way',
    body: 'Courier picked it up at 09:14. Track it live from the app.',
  },
  {
    appName: 'Acme Status',
    icon: 'solar:bolt-bold',
    title: 'Deploy finished',
    body: 'main → production in 48 s. All checks passed.',
  },
  {
    appName: 'Acme Learn',
    icon: 'solar:cup-first-bold',
    title: 'Day 3 of your course',
    body: 'Sent at 9 am in your own time zone.',
  },
  {
    appName: 'Acme ID',
    icon: 'solar:shield-keyhole-bold',
    title: 'New sign-in from Firefox',
    body: 'Lisbon, Portugal. Not you? Lock your account in one tap.',
  },
  {
    appName: 'Acme Chat',
    icon: 'solar:chat-round-dots-bold',
    title: 'Maya replied to your thread',
    body: '“Looks good, ship it after lunch.”',
  },
  {
    appName: 'Acme Shop',
    icon: 'solar:bag-check-bold',
    title: 'Back in stock in your size',
    body: 'We are holding the trail runners for you until 18:00.',
  },
];

/** How many cards are on screen; their indent, opacity and time label by position. */
const VISIBLE = 3;
const SLOT = [
  { indent: 0, opacity: 1, time: 'now' },
  { indent: 24, opacity: 0.8, time: '2m' },
  { indent: 48, opacity: 0.6, time: '9m' },
];
/** A new notification drops in this often (paused while the tab is hidden). */
const CYCLE_MS = 3800;

/**
 * Three sample notifications that gently float. Every few seconds the oldest fades out,
 * the others slide down a slot (FLIP) and a new one drops in on top. Decorative only:
 * the panel is `aria-hidden`. Reduced motion: a still stack.
 */
const NotificationStack: React.FC = () => {
  const root = useRef<HTMLDivElement>(null);
  // Indexes into SAMPLES, newest first.
  const [stack, setStack] = useState<number[]>(() => SAMPLES.slice(0, VISIBLE).map((_, i) => i));
  const nextSample = useRef(VISIBLE % SAMPLES.length);
  // Positions and opacity of each card just before the stack changed, for the FLIP below.
  const before = useRef<Map<number, { left: number; top: number; opacity: number }> | null>(null);

  const { contextSafe } = useGSAP({ scope: root });

  const advance = contextSafe(() => {
    const el = root.current;
    // Panel hidden (below lg) or reduced motion: nothing to show.
    if (!el || el.offsetParent === null || motion.reduced()) {
      return;
    }
    const cards = Array.from(el.querySelectorAll<HTMLElement>('[data-card]'));
    const oldest = cards[cards.length - 1];
    if (!oldest) {
      return;
    }
    gsap.to(oldest, {
      autoAlpha: 0,
      y: 18,
      scale: 0.96,
      duration: DUR.exit + 0.1,
      ease: EASE.in,
      onComplete: () => {
        const snapshot = new Map<number, { left: number; top: number; opacity: number }>();
        cards.forEach((card) => {
          const rect = card.getBoundingClientRect();
          snapshot.set(Number(card.dataset.card), {
            left: rect.left,
            top: rect.top,
            opacity: Number(gsap.getProperty(card, 'opacity')),
          });
        });
        before.current = snapshot;
        const next = nextSample.current;
        nextSample.current = (next + 1) % SAMPLES.length;
        setStack((prev) => [next, ...prev.slice(0, VISIBLE - 1)]);
      },
    });
  });

  // Keep the timer pointed at the latest `advance` without restarting it every render.
  const advanceRef = useRef(advance);
  advanceRef.current = advance;

  useEffect(() => {
    if (motion.reduced()) {
      return;
    }
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      if (document.hidden) {
        return; // Paused; `visibilitychange` restarts it.
      }
      timer = window.setTimeout(() => {
        advanceRef.current();
        schedule();
      }, CYCLE_MS);
    };
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, []);

  // FLIP: after the stack re-renders, move each card from where it was to its new slot,
  // and drop the new card in on top.
  useGSAP(
    () => {
      const snapshot = before.current;
      before.current = null;
      const el = root.current;
      if (!snapshot || !el) {
        return;
      }
      el.querySelectorAll<HTMLElement>('[data-card]').forEach((card, slot) => {
        const target = SLOT[slot]?.opacity ?? 1;
        const prev = snapshot.get(Number(card.dataset.card));
        if (!prev) {
          gsap.fromTo(
            card,
            { autoAlpha: 0, y: -32, scale: 0.94 },
            { autoAlpha: target, y: 0, scale: 1, duration: 0.55, ease: 'back.out(1.5)' }
          );
          return;
        }
        const now = card.getBoundingClientRect();
        gsap.fromTo(
          card,
          { x: prev.left - now.left, y: prev.top - now.top, opacity: prev.opacity },
          { x: 0, y: 0, opacity: target, duration: 0.5, ease: EASE.out }
        );
      });
    },
    { scope: root, dependencies: [stack] }
  );

  return (
    <div ref={root} className="max-w-sm space-y-3">
      {stack.map((sample, slot) => {
        const n = SAMPLES[sample];
        return (
          <div
            key={sample}
            data-card={sample}
            style={{ marginLeft: SLOT[slot].indent, opacity: SLOT[slot].opacity }}
          >
            <FloatingCard seed={sample}>
              <NotificationCard
                variant="mobile"
                appName={n.appName}
                time={SLOT[slot].time}
                icon={n.icon}
                title={n.title}
                body={n.body}
                unread={slot === 0}
              />
            </FloatingCard>
          </div>
        );
      })}
    </div>
  );
};

/** Bobs its child a few pixels up and down, each card on its own rhythm. */
const FloatingCard: React.FC<{ seed: number; children: React.ReactNode }> = ({
  seed,
  children,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      if (motion.reduced()) {
        return;
      }
      gsap.to(ref.current, {
        y: seed % 2 === 0 ? -5 : 5,
        duration: 2.6 + (seed % 3) * 0.45,
        ease: 'sine.inOut',
        yoyo: true,
        repeat: -1,
        delay: (seed % 4) * 0.3,
      });
    },
    { scope: ref }
  );
  return <div ref={ref}>{children}</div>;
};
