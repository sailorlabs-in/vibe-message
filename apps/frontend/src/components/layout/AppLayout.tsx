import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  RiApps2Line,
  RiBookOpenLine,
  RiCloseLine,
  RiDashboardLine,
  RiLogoutBoxRLine,
  RiMenuLine,
  RiTimerLine,
  RiUserSettingsLine,
  RiShieldUserLine,
  type RemixiconComponentType,
} from '@remixicon/react';
import { useAuth } from '@/context/AuthContext';
import { useSystem } from '@/context/SystemContext';
import { ORIGINAL_DOCS_URL } from '@/constants/config';
import { Avatar, RouteTransition } from '@/components/ui';
import { DUR, EASE, gsap, motion } from '@/lib/gsap';
import { usePresence } from '@/lib/presence';
import { NotificationBell } from '@/features/notifications/components/NotificationBell';
import { NotificationPrompt } from '@/features/notifications/components/NotificationPrompt';
import { SignOutDialog } from '@/components/system/SignOutDialog';
import { cn } from '@/utils/cn';
import { Logo } from './Logo';
import { ThemeSwitcher } from './ThemeSwitcher';

interface NavItem {
  to: string;
  label: string;
  Icon: RemixiconComponentType;
  external?: boolean;
  hidden?: boolean;
}

const DESKTOP = '(min-width: 1024px)';

/**
 * Signed-in shell: ink rail on the left (fixed on desktop, a drawer on mobile) and the
 * screen on the right, max width `max-w-page`. Screens render their own <PageHeader>.
 */
export const AppLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const { isSelfHosted } = useSystem();
  const [open, setOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia(DESKTOP).matches);
  const [mounted, unmount] = usePresence(open);
  const overlay = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const wasMounted = useRef(false);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);

  // Escape closes; focus moves into the drawer and back to the menu button.
  useEffect(() => {
    if (!open) {
      return;
    }
    closeButton.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      menuButton.current?.focus({ preventScroll: true });
    };
  }, [open]);

  // The page behind the drawer does not scroll while it is on screen.
  useEffect(() => {
    if (!mounted) {
      return;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mounted]);

  // Past the lg breakpoint the rail is always visible, so the drawer closes.
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP);
    const onChange = () => {
      setIsDesktop(mq.matches);
      if (mq.matches) {
        setOpen(false);
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Slide in / out. Interruptible: each run kills the last and starts from where it is.
  useLayoutEffect(() => {
    const scope = overlay.current;
    const fresh = mounted && !wasMounted.current;
    wasMounted.current = mounted;
    if (!mounted || !scope) {
      return;
    }
    const ctx = gsap.context(() => {
      if (motion.reduced()) {
        if (!open) {
          unmount();
        }
        return;
      }
      if (open) {
        if (fresh) {
          gsap.set('[data-drawer-backdrop]', { opacity: 0 });
          gsap.set('[data-drawer-panel]', { xPercent: -100 });
          gsap.set('[data-drawer-panel] nav > *', { opacity: 0, x: -12 });
        }
        gsap
          .timeline({ defaults: { ease: EASE.out } })
          .to('[data-drawer-backdrop]', { opacity: 1, duration: DUR.enter }, 0)
          .to('[data-drawer-panel]', { xPercent: 0, duration: 0.3 }, 0)
          .to(
            '[data-drawer-panel] nav > *',
            { opacity: 1, x: 0, duration: DUR.enter, stagger: 0.03, clearProps: 'transform' },
            0.08
          );
      } else {
        gsap
          .timeline({ defaults: { ease: EASE.in }, onComplete: unmount })
          .to('[data-drawer-panel]', { xPercent: -100, duration: 0.22 }, 0)
          .to('[data-drawer-backdrop]', { opacity: 0, duration: 0.22 }, 0);
      }
    }, scope);
    return () => ctx.kill();
  }, [open, mounted, unmount]);

  const isSuper = user?.role === 'SUPER_ADMIN';
  const nav: NavItem[] = [
    { to: '/dashboard', label: 'Overview', Icon: RiDashboardLine },
    { to: '/apps', label: 'Apps', Icon: RiApps2Line },
    { to: '/cron-jobs', label: 'Cron jobs', Icon: RiTimerLine },
    { to: '/super/users', label: 'Users', Icon: RiShieldUserLine, hidden: !isSuper },
  ];
  const secondary: NavItem[] = [
    {
      to: isSelfHosted ? ORIGINAL_DOCS_URL : '/docs',
      label: 'Documentation',
      Icon: RiBookOpenLine,
      external: isSelfHosted,
    },
    { to: '/profile', label: 'Account settings', Icon: RiUserSettingsLine },
  ];

  // Mounted once, in whichever bar is on screen: each bell polls the inbox.
  const bell = user && <NotificationBell email={user.email} />;

  const renderRail = (trailing?: React.ReactNode) => (
    <div className="flex h-full flex-col bg-rail text-rail-fg">
      <div className="flex h-16 items-center px-5">
        <Link to="/dashboard" aria-label="Overview">
          <Logo
            tone="light"
            suffix={
              isSelfHosted ? (
                <span className="rounded bg-rail-hover px-1.5 py-[3px] text-2xs font-semibold leading-none text-rail-muted">
                  Self-hosted
                </span>
              ) : undefined
            }
          />
        </Link>
        {trailing && <div className="-mr-2 ml-auto">{trailing}</div>}
      </div>
      <nav aria-label="App" className="flex-1 space-y-0.5 px-3 pt-4">
        {nav
          .filter((n) => !n.hidden)
          .map((n) => (
            <RailLink key={n.to} item={n} />
          ))}
        <div className="!mt-6 mb-2 h-px bg-rail-line" />
        {secondary.map((n) => (
          <RailLink key={n.label} item={n} />
        ))}
      </nav>
      <div className="space-y-3 border-t border-rail-line p-4">
        <ThemeSwitcher onRail />
        {user && (
          <div className="flex items-center gap-3">
            <Avatar
              name={user.name}
              email={user.email}
              size={32}
              className="bg-rail-fg text-rail"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{user.name || user.email}</p>
              <p className="truncate text-2xs text-rail-muted">
                {isSuper ? 'Super admin' : user.email}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setConfirmSignOut(true);
              }}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex h-8 w-8 items-center justify-center rounded-control text-rail-muted hover:bg-rail-hover hover:text-rail-fg"
            >
              <RiLogoutBoxRLine size={17} />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[200] focus:rounded-control focus:bg-ink focus:px-3 focus:py-2 focus:text-canvas"
      >
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">
        {renderRail(isDesktop && bell)}
      </aside>
      <NotificationPrompt />

      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-rail-line bg-rail px-4 text-rail-fg lg:hidden">
        <button
          ref={menuButton}
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open navigation"
          aria-expanded={open}
          aria-controls="app-drawer"
          className="inline-flex h-9 w-9 items-center justify-center rounded-control hover:bg-rail-hover"
        >
          <RiMenuLine size={20} />
        </button>
        <Link to="/dashboard" aria-label="Overview">
          <Logo tone="light" />
        </Link>
        {!isDesktop && <div className="ml-auto">{bell}</div>}
      </div>

      {mounted && (
        <div ref={overlay} className="fixed inset-0 z-50 lg:hidden">
          <div
            data-drawer-backdrop
            aria-hidden
            className="absolute inset-0 bg-[rgb(var(--c-shadow)/0.5)]"
            onClick={() => setOpen(false)}
          />
          <div
            id="app-drawer"
            data-drawer-panel
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-pop"
          >
            {renderRail()}
            <button
              ref={closeButton}
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-4 inline-flex h-8 w-8 items-center justify-center rounded-control text-rail-muted hover:bg-rail-hover hover:text-rail-fg"
            >
              <RiCloseLine size={18} />
            </button>
          </div>
        </div>
      )}

      <SignOutDialog
        open={confirmSignOut}
        onClose={() => setConfirmSignOut(false)}
        onConfirm={logout}
      />

      <main id="main" className="lg:pl-64">
        <div className="mx-auto w-full max-w-page px-4 pb-16 pt-8 sm:px-6 lg:px-10 lg:pt-12">
          <RouteTransition>
            <Outlet />
          </RouteTransition>
        </div>
      </main>
    </div>
  );
};

const RailLink: React.FC<{ item: NavItem }> = ({ item }) => {
  const cls = (active: boolean) =>
    cn(
      'relative flex h-10 items-center gap-3 rounded-control px-3 text-sm font-semibold transition-colors',
      active
        ? 'bg-rail-hover text-rail-fg'
        : 'text-rail-muted hover:bg-rail-hover/60 hover:text-rail-fg'
    );
  const content = (active: boolean) => (
    <>
      {active && (
        <span className="absolute -left-3 top-2 h-6 w-[3px] rounded-r bg-signal" aria-hidden />
      )}
      <item.Icon size={18} />
      {item.label}
    </>
  );
  if (item.external) {
    return (
      <a href={item.to} target="_blank" rel="noreferrer" className={cls(false)}>
        {content(false)}
      </a>
    );
  }
  return (
    <NavLink to={item.to} className={({ isActive }) => cls(isActive)}>
      {({ isActive }) => content(isActive)}
    </NavLink>
  );
};
