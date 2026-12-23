import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ButtonLink, Panel, PanelHeader } from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';

export interface ChecklistStep {
  title: string;
  description: string;
  done: boolean;
  action?: { label: string; to: string; external?: boolean };
}

/** A check mark drawn as one stroke (`pathLength` 1), so it can be drawn on. */
const DrawnCheck: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      data-check-path
      d="M5 12.5l4.5 4.5L19 7.5"
      pathLength={1}
      stroke="currentColor"
      strokeWidth={2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={1}
      strokeDashoffset={0}
    />
  </svg>
);

/** The three steps from a new account to a first delivered notification, in order. */
export const DashboardChecklist: React.FC<{ steps: ChecklistStep[] }> = ({ steps }) => {
  const next = steps.findIndex((s) => !s.done);
  const doneCount = steps.filter((s) => s.done).length;
  const list = useRef<HTMLOListElement>(null);
  const ticked = useRef<boolean[]>([]);
  const doneKey = steps.map((s) => (s.done ? 1 : 0)).join('');

  // Every step that is (or just became) done ticks: the circle pops, then the check draws on.
  useGSAP(
    () => {
      const root = list.current;
      if (!root) {
        return;
      }
      const fresh = steps.flatMap((s, i) => (s.done && !ticked.current[i] ? [i] : []));
      ticked.current = steps.map((s) => s.done);
      if (fresh.length === 0 || motion.reduced()) {
        return;
      }
      const tl = gsap.timeline({ delay: 0.3 });
      fresh.forEach((i, order) => {
        const item = root.querySelector<HTMLElement>(`[data-step="${i}"]`);
        const badge = item?.querySelector<HTMLElement>('[data-check]');
        const path = item?.querySelector<SVGPathElement>('[data-check-path]');
        if (!badge || !path) {
          return;
        }
        const at = order * 0.14;
        tl.fromTo(
          badge,
          { scale: 0.6, opacity: 0 },
          { scale: 1, opacity: 1, duration: DUR.enter, ease: EASE.spring },
          at
        ).fromTo(
          path,
          { strokeDashoffset: 1 },
          { strokeDashoffset: 0, duration: 0.34, ease: 'power2.out' },
          at + 0.12
        );
      });
    },
    { scope: list, dependencies: [doneKey] }
  );
  return (
    <Panel>
      <PanelHeader
        title="Get set up"
        description="From a new account to your first notification on a real device."
        actions={
          <span className="tabular text-sm text-ink-muted">
            {doneCount} of {steps.length} done
          </span>
        }
      />
      <ol ref={list} className="divide-y divide-line">
        {steps.map((step, i) => {
          const current = i === next;
          return (
            <li key={step.title} data-step={i} className="flex gap-4 px-5 py-4">
              <span
                aria-hidden
                data-check={step.done ? '' : undefined}
                className={cn(
                  'tabular mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                  step.done
                    ? 'bg-ok-soft text-ok'
                    : current
                      ? 'bg-ink text-canvas'
                      : 'border border-line-strong text-ink-muted'
                )}
              >
                {step.done ? <DrawnCheck /> : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    'text-sm font-semibold',
                    step.done ? 'text-ink-muted line-through decoration-line-strong' : 'text-ink'
                  )}
                >
                  {step.title}
                  <span className="sr-only">{step.done ? ' (done)' : ''}</span>
                </p>
                {!step.done && <p className="mt-0.5 text-sm text-ink-soft">{step.description}</p>}
              </div>
              {!step.done && step.action && (
                <div className="shrink-0 self-center">
                  {step.action.external ? (
                    <a
                      href={step.action.to}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-semibold text-primary hover:underline"
                    >
                      {step.action.label}
                    </a>
                  ) : current ? (
                    <ButtonLink to={step.action.to} size="sm">
                      {step.action.label}
                    </ButtonLink>
                  ) : (
                    <Link
                      to={step.action.to}
                      className="text-sm font-semibold text-primary hover:underline"
                    >
                      {step.action.label}
                    </Link>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
};
