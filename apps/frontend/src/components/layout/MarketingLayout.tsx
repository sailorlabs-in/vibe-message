import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { RiCloseLine, RiMenuLine } from '@remixicon/react';
import { useAuth } from '@/context/AuthContext';
import { HEALTH_POLL_MS, useGetHealthQuery } from '@/store/api';
import { ButtonLink, IconButton, RouteTransition } from '@/components/ui';
import { gsap, motion, useGSAP } from '@/lib/gsap';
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

/** Public pages: landing, docs, legal. Slim top bar + footer with live API status. */
export const MarketingLayout: React.FC = () => {
  const { user } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const drawer = useRef<HTMLDivElement>(null);
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => setOpen(false), [location.pathname, location.hash]);

  useEffect(() => {
    if (open && drawer.current && !motion.reduced()) {
      gsap.fromTo(drawer.current, { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.22 });
    }
  }, [open]);

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[200] focus:rounded-control focus:bg-ink focus:px-3 focus:py-2 focus:text-canvas"
      >
        Skip to content
      </a>
      <header
        className={cn(
          'sticky top-0 z-50 border-b transition-colors duration-200',
          scrolled ? 'border-line bg-canvas/90 backdrop-blur-md' : 'border-transparent bg-canvas'
        )}
      >
        <div className="mx-auto flex h-16 max-w-page items-center gap-6 px-4 sm:px-6">
          <Link to="/" aria-label="Vibe Message home">
            <Logo />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
            {navLinks.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  cn(
                    'rounded-control px-3 py-2 text-sm font-semibold transition-colors hover:text-ink',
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
              className="rounded-control px-3 py-2 text-sm font-semibold text-ink-soft hover:text-ink"
            >
              GitHub
            </a>
          </nav>
          <div className="ml-auto hidden items-center gap-2 lg:flex">
            <ThemeSwitcher />
            {user ? (
              <ButtonLink to="/dashboard" variant="ink" size="sm">
                Open dashboard
              </ButtonLink>
            ) : (
              <>
                <ButtonLink to="/login" variant="ghost" size="sm">
                  Sign in
                </ButtonLink>
                <ButtonLink to="/signup" variant="ink" size="sm">
                  Create free account
                </ButtonLink>
              </>
            )}
          </div>
          <IconButton
            label={open ? 'Close menu' : 'Open menu'}
            className="ml-auto lg:hidden"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
          >
            {open ? <RiCloseLine size={20} /> : <RiMenuLine size={20} />}
          </IconButton>
        </div>
        {open && (
          <div ref={drawer} className="border-t border-line bg-canvas px-4 pb-5 pt-2 lg:hidden">
            <nav aria-label="Mobile" className="flex flex-col">
              {navLinks.map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  className="border-b border-line py-3 text-base font-semibold text-ink"
                >
                  {l.label}
                </Link>
              ))}
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noreferrer"
                className="border-b border-line py-3 text-base font-semibold text-ink"
              >
                GitHub
              </a>
            </nav>
            <div className="mt-4 flex items-center justify-between gap-3">
              <ThemeSwitcher />
              {user ? (
                <ButtonLink to="/dashboard" variant="ink" size="sm">
                  Open dashboard
                </ButtonLink>
              ) : (
                <div className="flex gap-2">
                  <ButtonLink to="/login" variant="secondary" size="sm">
                    Sign in
                  </ButtonLink>
                  <ButtonLink to="/signup" variant="ink" size="sm">
                    Create account
                  </ButtonLink>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <main id="main" className="flex-1">
        <RouteTransition>
          <Outlet />
        </RouteTransition>
      </main>

      <MarketingFooter />
    </div>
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
