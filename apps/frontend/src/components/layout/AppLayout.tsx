import React, { useEffect, useRef, useState } from 'react';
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
import { gsap, motion } from '@/lib/gsap';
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

/**
 * Signed-in shell: ink rail on the left (fixed on desktop, a drawer on mobile) and the
 * screen on the right, max width `max-w-page`. Screens render their own <PageHeader>.
 */
export const AppLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const { isSelfHosted } = useSystem();
  const [open, setOpen] = useState(false);
  const drawer = useRef<HTMLDivElement>(null);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);

  useEffect(() => {
    if (!open || !drawer.current) {
      return;
    }
    if (!motion.reduced()) {
      gsap.fromTo(drawer.current, { x: '-100%' }, { x: 0, duration: 0.28, ease: 'power3.out' });
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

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

  const rail = (
    <div className="flex h-full flex-col bg-rail text-rail-fg">
      <div className="flex h-16 items-center px-5">
        <Link to="/dashboard" aria-label="Overview">
          <Logo
            tone="light"
            suffix={
              isSelfHosted ? (
                <span className="rounded bg-rail-hover px-1.5 py-0.5 text-2xs font-semibold text-rail-muted">
                  Self-hosted
                </span>
              ) : undefined
            }
          />
        </Link>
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
              onClick={logout}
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
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">{rail}</aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-rail-line bg-rail px-4 text-rail-fg lg:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open navigation"
          className="inline-flex h-9 w-9 items-center justify-center rounded-control hover:bg-rail-hover"
        >
          <RiMenuLine size={20} />
        </button>
        <Link to="/dashboard" aria-label="Overview">
          <Logo tone="light" />
        </Link>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-[rgb(var(--c-shadow)/0.5)]"
            onClick={() => setOpen(false)}
          />
          <div ref={drawer} className="absolute inset-y-0 left-0 w-72 max-w-[85vw]">
            {rail}
            <button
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
