import React from 'react';
import { Link } from 'react-router-dom';
import { RiCheckLine } from '@remixicon/react';
import { ButtonLink, Panel, PanelHeader } from '@/components/ui';
import { cn } from '@/utils/cn';

export interface ChecklistStep {
  title: string;
  description: string;
  done: boolean;
  action?: { label: string; to: string; external?: boolean };
}

/** The three steps from a new account to a first delivered notification, in order. */
export const DashboardChecklist: React.FC<{ steps: ChecklistStep[] }> = ({ steps }) => {
  const next = steps.findIndex((s) => !s.done);
  const doneCount = steps.filter((s) => s.done).length;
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
      <ol className="divide-y divide-line">
        {steps.map((step, i) => {
          const current = i === next;
          return (
            <li key={step.title} className="flex gap-4 px-5 py-4">
              <span
                aria-hidden
                className={cn(
                  'tabular mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                  step.done
                    ? 'bg-ok-soft text-ok'
                    : current
                      ? 'bg-ink text-canvas'
                      : 'border border-line-strong text-ink-muted'
                )}
              >
                {step.done ? <RiCheckLine size={16} /> : i + 1}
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
