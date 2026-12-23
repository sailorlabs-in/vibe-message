import { cn } from '@/app/_lib/cn';
import type { LogEntry, LogLevel } from '@/app/_lib/types';

const LEVEL: Record<LogLevel, { label: string; className: string }> = {
  ok: { label: 'ok', className: 'text-ok' },
  err: { label: 'error', className: 'text-bad' },
  sync: { label: 'call', className: 'text-primary' },
  msg: { label: 'push', className: 'text-signal-ink' },
  warn: { label: 'warn', className: 'text-signal-ink' },
};

export interface ActivityLogProps {
  logs: LogEntry[];
  onClear: () => void;
}

/** Every SDK call and callback, newest first. */
export function ActivityLog({ logs, onClear }: ActivityLogProps) {
  return (
    <section
      aria-labelledby="activity-title"
      className="overflow-hidden rounded-panel border border-line bg-surface"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line py-1.5 pl-4 pr-1.5">
        <h2 id="activity-title" className="text-sm font-bold text-ink">
          Activity
        </h2>
        <button
          type="button"
          onClick={onClear}
          disabled={logs.length === 0}
          className="rounded-control px-2.5 py-1.5 text-2xs font-semibold text-ink-soft transition-colors hover:bg-raised hover:text-ink disabled:opacity-40"
        >
          Clear
        </button>
      </div>
      {logs.length === 0 ? (
        <p className="px-4 py-6 text-center text-xs text-ink-muted">
          SDK calls and messages show up here as they happen.
        </p>
      ) : (
        <ol
          role="log"
          aria-live="polite"
          className="scrollbar-thin max-h-72 overflow-y-auto py-1.5 font-mono text-2xs"
        >
          {logs.map((log, i) => (
            <li
              key={log.id}
              className={cn(
                'grid grid-cols-[4.75rem_2.75rem_minmax(0,1fr)] gap-x-2 px-4 py-1',
                i === 0 && 'animate-rise bg-raised/60'
              )}
            >
              <span className="tabular text-ink-muted">{log.time}</span>
              <span className={cn('font-semibold', LEVEL[log.level].className)}>
                {LEVEL[log.level].label}
              </span>
              <span className="break-words text-ink-soft">{log.text}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
