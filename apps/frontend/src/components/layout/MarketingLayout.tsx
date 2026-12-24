import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { HEALTH_POLL_MS, useGetHealthQuery } from '@/store/api';
import { ButtonLink, RouteTransition } from '@/components/ui';
import { DUR, EASE, gsap, motion, useGSAP } from '@/lib/gsap';
import { usePresence } from '@/lib/presence';
import { cn } from '@/utils/cn';
import { Logo } from './Logo';
import { ThemeSwitcher } from './ThemeSwitcher';

const GITHUB_URL = 'https://github.com/sailorlabs-in/vibe-message';
const NPM_URL = 'https://www.npmjs.com/package/vibe-message';
const DEMO_URL = 'https://vibemessage.sailorlabs.in/demo-app';

const navLinks = [
  { to: '/#how-it-works', label: 'How it works' },
  { to: '/#self-host', label: 'Self-hosting' },
  { to: '/docs', label: 'Docs' },
];

/** Public pages: landing, docs, legal. Floating pill header + footer with live API status. */
export const MarketingLayout: React.FC = () => (
  <div className="flex min-h-screen flex-col">
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[200] focus:rounded-control focus:bg-ink focus:px-3 focus:py-2 focus:text-canvas"
    >
      Skip to content
    </a>
    <MarketingHeader />

    <main id="main" className="flex-1">
      <RouteTransition>
        <Outlet />
      </RouteTransition>
    </main>

    <MarketingFooter />
  </div>
);

/**
 * Sticky header: a floating pill, 4rem tall in total (docs sidebars stick below it at
 * `top-16`). Below `lg` the pill holds the logo and a menu toggle; the menu opens as a
 * card under the pill and plays its exit before it unmounts.
 */
const MarketingHeader: React.FC = () => {
  const { user } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [mounted, unmount] = usePresence(open);
  const root = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const wasMounted = useRef(false);
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => setOpen(false), [location.pathname, location.hash]);

  // Escape closes the menu and gives focus back to the toggle.
  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  // The menu closes itself when the viewport grows past the mobile breakpoint.
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => mq.matches && setOpen(false);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Enter / exit. Interruptible: each run kills the previous one and animates from where
  // things are, so a quick double tap never jumps.
  useLayoutEffect(() => {
    const scope = root.current;
    if (!scope) {
      return;
    }
    const fresh = mounted && !wasMounted.current;
    wasMounted.current = mounted;
    const ctx = gsap.context(() => {
      const bars = { top: '[data-bar="top"]', bottom: '[data-bar="bottom"]' };
      if (motion.reduced()) {
        gsap.set(bars.top, { y: open ? 0 : -3.5, rotate: open ? 45 : 0 });
        gsap.set(bars.bottom, { y: open ? 0 : 3.5, rotate: open ? -45 : 0 });
        if (!open && mounted) {
          unmount();
        }
        return;
      }
      gsap.to(bars.top, { y: open ? 0 : -3.5, rotate: open ? 45 : 0, duration: DUR.enter });
      gsap.to(bars.bottom, { y: open ? 0 : 3.5, rotate: open ? -45 : 0, duration: DUR.enter });
      if (!mounted) {
        return;
      }
      if (open) {
        if (fresh) {
          gsap.set('[data-menu-backdrop]', { opacity: 0 });
          gsap.set('[data-menu-panel]', { opacity: 0, y: -10, scale: 0.97 });
          gsap.set('[data-menu-item]', { opacity: 0, y: 8 });
        }
        const tl = gsap.timeline({ defaults: { ease: EASE.out } });
        tl.to('[data-menu-backdrop]', { opacity: 1, duration: DUR.enter }, 0)
          .to('[data-menu-panel]', { opacity: 1, y: 0, scale: 1, duration: DUR.enter }, 0)
          .to(
            '[data-menu-item]',
            { opacity: 1, y: 0, duration: DUR.enter, stagger: 0.035, clearProps: 'transform' },
            0.06
          );
      } else {
        const tl = gsap.timeline({ defaults: { ease: EASE.in }, onComplete: unmount });
        tl.to('[data-menu-item]', { opacity: 0, duration: 0.1 }, 0)
          .to('[data-menu-panel]', { opacity: 0, y: -6, scale: 0.98, duration: DUR.exit }, 0.04)
          .to('[data-menu-backdrop]', { opacity: 0, duration: DUR.exit }, 0.04);
      }
    }, scope);
    return () => ctx.kill();
  }, [open, mounted, unmount]);

  const pill = cn(
    'relative flex h-12 items-center gap-4 rounded-full border pl-4 pr-1.5 backdrop-blur-md transition-[background-color,border-color,box-shadow] duration-200',
    scrolled || open
      ? 'border-line bg-canvas/85 shadow-pop'
      : 'border-line/70 bg-canvas/60 shadow-none'
  );

  return (
    <header ref={root} className="sticky top-0 z-50 px-2 py-2 sm:px-4">
      {mounted && (
        <div
          data-menu-backdrop
          aria-hidden
          className="fixed inset-0 -z-10 bg-[rgb(var(--c-shadow)/0.35)] lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="relative mx-auto max-w-page">
        <div className={pill}>
          <Link to="/" aria-label="Vibe Message home" className="shrink-0 flex items-center">
            <Logo />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-0.5 lg:flex">
            {navLinks.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  cn(
                    'rounded-full px-3 py-1.5 text-sm font-semibold transition-colors hover:bg-raised hover:text-ink',
                    isActive && !l.to.includes('#') ? 'text-ink' : 'text-ink-soft'
                  )
                }
              >
                {l.label}
              </NavLink>
            ))}
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="rounded-full px-3 py-1.5 text-sm font-semibold text-ink-soft transition-colors hover:bg-raised hover:text-ink"
            >
              GitHub
            </a>
          </nav>
          <div className="ml-auto hidden items-center gap-2 lg:flex">
            <ThemeSwitcher />
            {user ? (
              <ButtonLink to="/dashboard" variant="ink" size="sm" className="rounded-full">
                Open dashboard
              </ButtonLink>
            ) : (
              <>
                <ButtonLink to="/login" variant="ghost" size="sm" className="rounded-full">
                  Sign in
                </ButtonLink>
                <ButtonLink to="/signup" variant="ink" size="sm" className="rounded-full">
                  Create free account
                </ButtonLink>
              </>
            )}
          </div>
          <button
            ref={toggle}
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="mobile-menu"
            className="relative ml-auto inline-flex h-9 w-9 items-center justify-center rounded-full text-ink transition-colors hover:bg-raised lg:hidden"
          >
            <span
              data-bar="top"
              aria-hidden
              className="absolute h-[1.5px] w-[18px] rounded-full bg-current"
              style={{ transform: 'translateY(-3.5px)' }}
            />
            <span
              data-bar="bottom"
              aria-hidden
              className="absolute h-[1.5px] w-[18px] rounded-full bg-current"
              style={{ transform: 'translateY(3.5px)' }}
            />
          </button>
        </div>

        {mounted && (
          <div
            id="mobile-menu"
            data-menu-panel
            className="absolute inset-x-0 top-[calc(100%+0.5rem)] max-h-[calc(100dvh-5.5rem)] origin-top overflow-y-auto rounded-[1.75rem] border border-line bg-canvas/95 p-2 shadow-pop backdrop-blur-xl lg:hidden"
          >
            <nav aria-label="Mobile" className="flex flex-col">
              {navLinks.map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  data-menu-item
                  onClick={() => setOpen(false)}
                  className="rounded-2xl px-4 py-3 text-base font-semibold text-ink transition-colors hover:bg-raised"
                >
                  {l.label}
                </Link>
              ))}
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noreferrer"
                data-menu-item
                className="rounded-2xl px-4 py-3 text-base font-semibold text-ink transition-colors hover:bg-raised"
              >
                GitHub
              </a>
            </nav>
            <div
              data-menu-item
              className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-line px-2 pb-1 pt-3"
            >
              <ThemeSwitcher />
              {user ? (
                <ButtonLink to="/dashboard" variant="ink" size="sm" className="rounded-full">
                  Open dashboard
                </ButtonLink>
              ) : (
                <div className="flex gap-2">
                  <ButtonLink to="/login" variant="secondary" size="sm" className="rounded-full">
                    Sign in
                  </ButtonLink>
                  <ButtonLink to="/signup" variant="ink" size="sm" className="rounded-full">
                    Create account
                  </ButtonLink>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
};

type StatusKind = 'loading' | 'ok' | 'degraded' | 'error';

const STATUS_LOOK: Record<StatusKind, { dot: string; text: string }> = {
  loading: { dot: 'bg-ink-muted', text: 'Checking API status' },
  ok: { dot: 'bg-ok', text: 'All systems delivering' },
  degraded: { dot: 'bg-signal', text: 'Delivery degraded' },
  error: { dot: 'bg-bad', text: 'API unreachable' },
};

/**
 * Footer API status, polled every `HEALTH_POLL_MS`. The dot sends out a soft pulse ring
 * while a check is in flight, then pops once as it settles into ok / degraded / down.
 * Reduced motion: a still dot.
 */
const StatusLine: React.FC = () => {
  const { data, isError, isFetching } = useGetHealthQuery(undefined, {
    pollingInterval: HEALTH_POLL_MS,
  });
  const status: StatusKind = isError ? 'error' : data ? data.status : 'loading';
  const look = STATUS_LOOK[status];
  const root = useRef<HTMLSpanElement>(null);
  const settledOnce = useRef(false);

  // Pulse while a check is in flight.
  useGSAP(
    () => {
      if (!isFetching || motion.reduced()) {
        return;
      }
      gsap.fromTo(
        '[data-ring]',
        { scale: 1, opacity: 0.55 },
        { scale: 2.6, opacity: 0, duration: 1.1, ease: 'power2.out', repeat: -1 }
      );
    },
    { scope: root, dependencies: [isFetching], revertOnUpdate: true }
  );

  // Settle: pop the dot when the status lands (or changes).
  useGSAP(
    () => {
      if (status === 'loading' || motion.reduced()) {
        return;
      }
      const first = !settledOnce.current;
      settledOnce.current = true;
      gsap.fromTo(
        '[data-dot]',
        { scale: first ? 0.4 : 1.6 },
        { scale: 1, duration: 0.45, ease: 'back.out(2.2)', clearProps: 'transform' }
      );
      gsap.fromTo(
        '[data-status-text]',
        { opacity: 0, y: 3 },
        { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out', clearProps: 'transform,opacity' }
      );
    },
    { scope: root, dependencies: [status] }
  );

  return (
    <span ref={root} className="inline-flex items-center gap-2 text-xs text-ink-soft">
      <span className="relative inline-flex h-2 w-2 shrink-0">
        <span data-ring className={cn('absolute inset-0 rounded-full opacity-0', look.dot)} />
        <span data-dot className={cn('relative h-2 w-2 rounded-full', look.dot)} />
      </span>
      <span data-status-text>
        {look.text}
        {status === 'ok' && data && (
          <span className="tabular text-ink-muted"> ({data.responseTimeMs} ms)</span>
        )}
      </span>
    </span>
  );
};

const MarketingFooter: React.FC = () => (
  <footer className="border-t border-line bg-surface">
    <div className="mx-auto grid max-w-page gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
      <div className="max-w-xs">
        <Logo />
        <p className="mt-3 text-sm text-ink-soft">
          Open-standard web push for developers. Free hosted tier, or run the whole stack yourself
          with Docker.
        </p>
        <div className="mt-4">
          <StatusLine />
        </div>
      </div>
      <FooterCol
        title="Product"
        links={[
          { label: 'How it works', to: '/#how-it-works' },
          { label: 'Self-hosting', to: '/#self-host' },
          { label: 'Live demo', href: DEMO_URL },
        ]}
      />
      <FooterCol
        title="Developers"
        links={[
          { label: 'Documentation', to: '/docs' },
          { label: 'npm package', href: NPM_URL },
          { label: 'Source on GitHub', href: GITHUB_URL },
        ]}
      />
      <FooterCol
        title="Company"
        links={[
          { label: 'License', to: '/license' },
          { label: 'Terms of service', to: '/terms-of-service' },
          { label: 'Contact support', href: 'mailto:service@sailorlabs.in' },
        ]}
      />
    </div>
    <div className="border-t border-line">
      <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-ink-muted sm:px-6">
        <span>© {new Date().getFullYear()} SailorLabs.in</span>
        <span>Built on the Web Push standard (RFC 8030, RFC 8291, VAPID).</span>
      </div>
    </div>
  </footer>
);

const FooterCol: React.FC<{
  title: string;
  links: Array<{ label: string; to?: string; href?: string }>;
}> = ({ title, links }) => (
  <div>
    <h2 className="text-sm font-bold text-ink">{title}</h2>
    <ul className="mt-3 space-y-2">
      {links.map((l) => (
        <li key={l.label}>
          {l.to ? (
            <Link to={l.to} className="text-sm text-ink-soft hover:text-ink">
              {l.label}
            </Link>
          ) : (
            <a
              href={l.href}
              target={l.href?.startsWith('http') ? '_blank' : undefined}
              rel="noreferrer"
              className="text-sm text-ink-soft hover:text-ink"
            >
              {l.label}
            </a>
          )}
        </li>
      ))}
    </ul>
  </div>
);
