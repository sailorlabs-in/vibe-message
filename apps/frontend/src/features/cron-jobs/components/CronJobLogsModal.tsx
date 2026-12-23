import React, { useEffect, useRef, useState } from 'react';
import { RiHistoryLine, RiRefreshLine } from '@remixicon/react';
import {
  Badge,
  Button,
  Callout,
  CopyButton,
  DescriptionList,
  EmptyState,
  IconButton,
  LoadingBlock,
  Modal,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { gsap, useGSAP, DUR, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';
import {
  getApiErrorMessage,
  useGetCronJobLogsQuery,
  type CronJob,
  type CronJobLog,
} from '@/store/api';
import { RunResultBadge, formatDateTime } from './CronJobBits';

const LOG_LIMIT = 50;

interface CronJobLogsModalProps {
  open: boolean;
  onClose: () => void;
  job: CronJob | null;
}

function prettyBody(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

export const CronJobLogsModal: React.FC<CronJobLogsModalProps> = ({ open, onClose, job }) => {
  const [chosenId, setChosenId] = useState<number | null>(null);
  const detail = useRef<HTMLDivElement>(null);

  // Fetched fresh on every open (cached runs show meanwhile); a "Run now" refetches it
  // while it is open. Skipped while closed.
  const { data, currentData, isFetching, isError, error, refetch } = useGetCronJobLogsQuery(
    { id: job?.id ?? 0, limit: LOG_LIMIT },
    { skip: !open || !job, refetchOnMountOrArgChange: true }
  );
  // While closing, keep the last runs on screen so the exit animation has its content.
  const logs: CronJobLog[] = (open ? currentData : data) ?? [];
  const loading = isFetching;

  useEffect(() => {
    if (open) {
      setChosenId(null);
    }
  }, [open, job]);

  // The chosen run, or the newest one when nothing (or a run no longer listed) is chosen.
  const selectedId =
    chosenId !== null && logs.some((l) => l.id === chosenId) ? chosenId : (logs[0]?.id ?? null);

  // Switching runs swaps the detail pane: a short fade so the change is visible.
  useGSAP(
    () => {
      if (!detail.current || selectedId === null || motion.reduced()) {
        return;
      }
      gsap.fromTo(
        detail.current,
        { opacity: 0, y: 4 },
        { opacity: 1, y: 0, duration: DUR.micro + 0.04 }
      );
    },
    { dependencies: [selectedId] }
  );

  const selected = logs.find((l) => l.id === selectedId) ?? null;

  return (
    <Modal
      open={open && !!job}
      onClose={onClose}
      size="xl"
      title={job ? `Runs of ${job.title}` : 'Runs'}
      description={
        job && (
          <span className="flex min-w-0 items-center gap-2">
            <span className="font-mono text-2xs font-semibold text-ink">{job.method}</span>
            <span className="truncate font-mono text-xs">{job.url}</span>
          </span>
        )
      }
      bodyClassName="p-0"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-2.5">
        <p className="text-xs text-ink-muted">
          Last {LOG_LIMIT} runs, newest first. Response bodies are cut at 2 KB.
        </p>
        <IconButton
          label="Refresh runs"
          size="sm"
          onClick={() => refetch()}
          disabled={loading || !open || !job}
        >
          <RiRefreshLine size={16} className={cn(loading && 'animate-spin')} />
        </IconButton>
      </div>

      {loading && logs.length === 0 ? (
        <LoadingBlock size="sm" label="Loading runs" className="min-h-[16rem]" />
      ) : isError && logs.length === 0 ? (
        <div className="px-5 py-5">
          <Callout
            tone="bad"
            action={
              <Button size="sm" variant="secondary" onClick={() => refetch()}>
                Retry
              </Button>
            }
          >
            {getApiErrorMessage(error, 'Could not load the run history.')}
          </Callout>
        </div>
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<RiHistoryLine size={20} />}
          title="No runs yet"
          description="Use Run now, or wait for the next scheduled run. Each run shows up here."
        />
      ) : (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="scrollbar-thin max-h-[22rem] overflow-y-auto border-b border-line lg:max-h-[60vh] lg:border-b-0 lg:border-r">
            <Table>
              <THead className="sticky top-0 z-[1] bg-surface">
                <TR>
                  <TH>Time</TH>
                  <TH>Result</TH>
                  <TH className="text-right">Duration</TH>
                  <TH className="hidden sm:table-cell">Trigger</TH>
                </TR>
              </THead>
              <TBody>
                {logs.map((log) => {
                  const active = log.id === selectedId;
                  return (
                    <TR
                      key={log.id}
                      interactive
                      tabIndex={0}
                      aria-selected={active}
                      onClick={() => setChosenId(log.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setChosenId(log.id);
                        }
                      }}
                      className={cn(
                        'outline-none focus-visible:bg-raised',
                        active && 'bg-primary-soft/50 hover:bg-primary-soft/60'
                      )}
                    >
                      <TD className="whitespace-nowrap text-xs text-ink-soft">
                        {formatDateTime(log.triggered_at)}
                      </TD>
                      <TD>
                        <RunResultBadge status={log.status} statusCode={log.status_code} />
                      </TD>
                      <TD className="tabular whitespace-nowrap text-right text-xs text-ink-soft">
                        {log.duration_ms} ms
                      </TD>
                      <TD className="hidden text-xs text-ink-soft sm:table-cell">
                        {log.is_manual ? 'Manual' : 'Schedule'}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </div>

          <div
            ref={detail}
            className="scrollbar-thin min-w-0 space-y-5 px-5 py-5 lg:max-h-[60vh] lg:overflow-y-auto"
          >
            {selected ? (
              <RunDetail log={selected} />
            ) : (
              <p className="text-sm text-ink-muted">Select a run to see its response.</p>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};

const RunDetail: React.FC<{ log: CronJobLog }> = ({ log }) => {
  const headers = log.response_headers ? Object.entries(log.response_headers) : [];
  return (
    <>
      <DescriptionList
        className="-mt-3"
        items={[
          {
            label: 'Result',
            value: <RunResultBadge status={log.status} statusCode={log.status_code} />,
          },
          {
            label: 'Status code',
            value: <span className="tabular font-mono">{log.status_code ?? 'None'}</span>,
          },
          { label: 'Duration', value: <span className="tabular">{log.duration_ms} ms</span> },
          { label: 'Started', value: formatDateTime(log.triggered_at) },
          {
            label: 'Trigger',
            value: log.is_manual ? <Badge tone="primary">Manual run</Badge> : <span>Schedule</span>,
          },
        ]}
      />

      {log.error_message && (
        <Callout tone="bad" title="Error">
          <span className="break-words font-mono text-xs">{log.error_message}</span>
        </Callout>
      )}

      <section>
        <h3 className="mb-2 text-sm font-bold text-ink">Response headers</h3>
        {headers.length === 0 ? (
          <p className="text-xs text-ink-muted">No headers captured.</p>
        ) : (
          <dl className="scrollbar-thin max-h-44 overflow-y-auto rounded-control bg-raised px-3 py-2 font-mono text-2xs leading-relaxed">
            {headers.map(([k, v]) => (
              <div key={k} className="flex gap-2">
                <dt className="shrink-0 text-ink-soft">{k}:</dt>
                <dd className="min-w-0 break-all text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-ink">Response body</h3>
          {log.response_body && <CopyButton value={log.response_body} label="Copy body" />}
        </div>
        {log.response_body ? (
          <pre className="scrollbar-thin max-h-72 overflow-auto whitespace-pre-wrap break-all rounded-control bg-raised px-3 py-2.5 font-mono text-2xs leading-relaxed text-ink">
            {prettyBody(log.response_body)}
          </pre>
        ) : (
          <p className="text-xs text-ink-muted">No response body captured.</p>
        )}
      </section>
    </>
  );
};
