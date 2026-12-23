import React from 'react';
import { Link, Outlet } from 'react-router-dom';
import { useSystem } from '@/context/SystemContext';
import { NotificationCard } from '@/components/ui';
import { Logo } from './Logo';
import { ThemeSwitcher } from './ThemeSwitcher';

/**
 * Sign-in, sign-up, password and verification screens: the form on the left, a quiet
 * ink panel on the right showing what the product delivers. The panel hides below `lg`.
 */
export const AuthLayout: React.FC = () => {
  const { isSelfHosted } = useSystem();
  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <div className="flex flex-col px-4 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link to={isSelfHosted ? '/login' : '/'} aria-label="Vibe Message home">
            <Logo />
          </Link>
          <ThemeSwitcher />
        </div>
        <main id="main" className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">
            <Outlet />
          </div>
        </main>
      </div>

      <aside aria-hidden className="relative hidden overflow-hidden bg-rail lg:block">
        <div className="absolute inset-0 flex flex-col justify-center px-14">
          <div className="max-w-sm space-y-3">
            <NotificationCard
              variant="mobile"
              appName="Acme Store"
              time="now"
              icon="solar:box-bold"
              title="Your order is on its way"
              body="Courier picked it up at 09:14. Track it live from the app."
              unread
            />
            <NotificationCard
              variant="mobile"
              appName="Acme Status"
              time="2m"
              icon="solar:bolt-bold"
              title="Deploy finished"
              body="main → production in 48 s. All checks passed."
              className="translate-x-6 opacity-80"
            />
            <NotificationCard
              variant="mobile"
              appName="Acme Learn"
              time="09:00"
              icon="solar:cup-first-bold"
              title="Day 3 of your course"
              body="Sent at 9 am in your own time zone."
              className="translate-x-12 opacity-60"
            />
          </div>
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
