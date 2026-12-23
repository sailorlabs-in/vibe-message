import { IconBook, IconLayout } from './icons';
import { LogoMark } from './logo';
import { ThemeToggle } from './theme-toggle';

const SITE = 'https://vibemessage.sailorlabs.in';

const linkClass =
  'inline-flex h-9 items-center gap-2 rounded-control px-2.5 text-sm font-medium text-ink-soft transition-colors hover:bg-raised hover:text-ink';

export function SiteHeader() {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex h-16 max-w-page items-center justify-between gap-3 px-4 sm:px-6">
        <a href={SITE} className="inline-flex min-w-0 items-center gap-2.5 rounded-control">
          <LogoMark />
          <span className="truncate text-[1.0625rem] font-bold tracking-[-0.02em] text-ink">
            Vibe Message
          </span>
          <span className="rounded-full bg-raised px-2 py-0.5 text-2xs font-semibold text-ink-soft">
            Demo
          </span>
        </a>
        <nav aria-label="Vibe Message" className="flex items-center gap-0.5">
          <a href={`${SITE}/docs`} className={linkClass}>
            <IconBook size={16} />
            <span className="hidden sm:inline">Docs</span>
            <span className="sr-only sm:hidden">Docs</span>
          </a>
          <a href={`${SITE}/dashboard`} className={linkClass}>
            <IconLayout size={16} />
            <span className="hidden sm:inline">Dashboard</span>
            <span className="sr-only sm:hidden">Dashboard</span>
          </a>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
