import React, { useRef } from 'react';
import { RiAlertLine } from '@remixicon/react';
import { getApiErrorMessage, useGetMyWarningsQuery } from '@/store/api';
import { Button, Callout, Panel, PanelHeader, useStaggerIn } from '@/components/ui';

const formatDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
};

/**
 * Warnings a super admin sent to the signed-in user (also emailed and pushed). Renders
 * nothing while loading or when there are none, so most accounts never see it.
 */
export const WarningsPanel: React.FC = () => {
  const { data: warnings = [], isError, error, isFetching, refetch } = useGetMyWarningsQuery();
  const list = useRef<HTMLUListElement>(null);
  useStaggerIn(list, '[data-warning]', warnings.length > 0, { y: 10, stagger: 0.06 });

  if (isError && warnings.length === 0) {
    return (
      <Callout
        tone="bad"
        title="Warnings from administrators did not load"
        action={
          <Button size="sm" variant="secondary" onClick={() => void refetch()} loading={isFetching}>
            Retry
          </Button>
        }
      >
        {getApiErrorMessage(error, 'Try again in a moment.')}
      </Callout>
    );
  }

  if (warnings.length === 0) {
    return null;
  }

  return (
    <Panel className="border-signal/50">
      <PanelHeader
        title={
          <span className="flex items-center gap-2">
            <RiAlertLine size={18} className="text-signal-ink" aria-hidden />
            Warnings from administrators
          </span>
        }
        description={
          warnings.length === 1
            ? 'A super admin sent you this warning. Repeated problems can lead to a ban.'
            : `A super admin sent you ${warnings.length} warnings. Repeated problems can lead to a ban.`
        }
      />
      <ul ref={list} className="divide-y divide-line">
        {warnings.map((w) => (
          <li key={w.id} data-warning className="flex gap-3 px-5 py-4">
            <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-signal" />
            <div className="min-w-0 flex-1">
              <p className="whitespace-pre-line break-words text-sm text-ink">{w.message}</p>
              <p className="tabular mt-1 text-xs text-ink-muted">{formatDate(w.created_at)}</p>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
};
