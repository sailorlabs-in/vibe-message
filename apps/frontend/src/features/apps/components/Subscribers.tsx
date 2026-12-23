import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiDeviceLine,
  RiRefreshLine,
  RiSearchLine,
} from '@remixicon/react';
import ApiRequest from '@/utils/ApiRequest';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { fetchAppById, unregisterAllAppDevices } from '@/store/slices/appsSlice';
import {
  Badge,
  Button,
  Callout,
  ConfirmDialog,
  EmptyState,
  IconButton,
  Input,
  Panel,
  PanelBody,
  PanelHeader,
  SkeletonRows,
  StatusBadge,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { apiErrorMessage, formatDateTime, rejectedMessage } from './AppDetailsShared';

/** One row of GET /apps/:id/subscribers (only active devices are returned). */
interface Subscriber {
  id: number;
  external_user_id: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  /** Browser family derived from the push endpoint, e.g. "Firefox" or "Web Push". */
  platform?: string;
  /** Present when the API includes it. */
  timezone?: string | null;
}

interface SubscribersProps {
  appId: string;
}

const PAGE_SIZE = 25;

export const Subscribers: React.FC<SubscribersProps> = ({ appId }) => {
  const dispatch = useAppDispatch();
  const app = useAppSelector((s) => s.apps.selectedApp);
  const isViewer = app?.currentUserRole === 'viewer';

  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const request = useRef(0);

  const load = useCallback(async () => {
    const ticket = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const res = await ApiRequest(`/apps/${appId}/subscribers`, 'get');
      if (ticket === request.current) {
        setSubscribers(Array.isArray(res?.data) ? res.data : []);
      }
    } catch (err) {
      if (ticket === request.current) {
        setError(apiErrorMessage(err, 'Could not load devices. Try again.'));
      }
    } finally {
      if (ticket === request.current) {
        setLoading(false);
      }
    }
  }, [appId]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return subscribers;
    }
    return subscribers.filter(
      (s) =>
        s.external_user_id.toLowerCase().includes(q) ||
        String(s.id) === q.replace(/^#/, '') ||
        (s.platform ?? '').toLowerCase().includes(q)
    );
  }, [subscribers, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const rows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const showTimezone = subscribers.some((s) => !!s.timezone);
  const activeCount = subscribers.filter((s) => s.is_active).length;
  const userCount = new Set(subscribers.map((s) => s.external_user_id)).size;

  const onRemoveAll = async () => {
    setRemoving(true);
    try {
      const result = await dispatch(unregisterAllAppDevices(appId));
      if (unregisterAllAppDevices.fulfilled.match(result)) {
        toast.success('All devices removed');
        setConfirmOpen(false);
        void load();
        void dispatch(fetchAppById(appId));
      } else {
        toast.error(rejectedMessage(result.payload, 'Could not remove the devices. Try again.'));
      }
    } finally {
      setRemoving(false);
    }
  };

  const summary =
    loading && subscribers.length === 0
      ? 'Loading devices'
      : `${subscribers.length.toLocaleString()} ${subscribers.length === 1 ? 'device' : 'devices'} for ${userCount.toLocaleString()} ${userCount === 1 ? 'user' : 'users'}. Devices appear here after your site calls registerDevice.`;

  return (
    <Panel>
      <PanelHeader
        title="Subscribers"
        description={summary}
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              icon={<RiRefreshLine size={16} />}
              onClick={() => void load()}
              disabled={loading}
            >
              Refresh
            </Button>
            {!isViewer && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setConfirmOpen(true)}
                disabled={removing || activeCount === 0}
              >
                Remove all devices
              </Button>
            )}
          </>
        }
      />

      {subscribers.length > 0 && (
        <div className="border-b border-line px-5 py-3">
          <label className="relative block max-w-sm">
            <span className="sr-only">Search devices</span>
            <RiSearchLine
              size={16}
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search by user id, device or browser"
              className="pl-9"
            />
          </label>
        </div>
      )}

      {error && subscribers.length === 0 ? (
        <PanelBody>
          <Callout
            tone="bad"
            title="Devices could not be loaded"
            action={
              <Button variant="secondary" size="sm" onClick={() => void load()}>
                Try again
              </Button>
            }
          >
            {error}
          </Callout>
        </PanelBody>
      ) : loading && subscribers.length === 0 ? (
        <SkeletonRows rows={4} />
      ) : subscribers.length === 0 ? (
        <EmptyState
          icon={<RiDeviceLine size={22} />}
          title="No devices yet"
          description="A device appears here once a browser on your site registers through the SDK. Copy the integration snippet from the overview to get started."
          action={
            <Link
              to="?tab=overview"
              className="text-sm font-semibold text-primary underline-offset-4 hover:underline"
            >
              Open the integration snippet
            </Link>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<RiSearchLine size={22} />}
          title="No devices match your search"
          description="Check the user id, or clear the search to see every device."
          action={
            <Button variant="secondary" size="sm" onClick={() => setQuery('')}>
              Clear search
            </Button>
          }
        />
      ) : (
        <>
          <Table>
            <THead>
              <TR>
                <TH>External user id</TH>
                <TH>Browser</TH>
                <TH>Status</TH>
                {showTimezone && <TH className="hidden lg:table-cell">Timezone</TH>}
                <TH className="hidden sm:table-cell">Registered</TH>
                <TH className="hidden md:table-cell">Last updated</TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((s) => (
                <TR key={s.id}>
                  <TD className="max-w-[18rem]">
                    <p className="truncate font-mono text-xs text-ink" title={s.external_user_id}>
                      {s.external_user_id}
                    </p>
                    <p className="tabular mt-0.5 text-2xs text-ink-muted">Device {s.id}</p>
                  </TD>
                  <TD>
                    <Badge>{s.platform || 'Web Push'}</Badge>
                  </TD>
                  <TD>
                    <StatusBadge status={s.is_active ? 'ACTIVE' : 'INACTIVE'} />
                  </TD>
                  {showTimezone && (
                    <TD className="hidden whitespace-nowrap text-ink-soft lg:table-cell">
                      {s.timezone || 'Unknown'}
                    </TD>
                  )}
                  <TD className="tabular hidden whitespace-nowrap text-ink-soft sm:table-cell">
                    {formatDateTime(s.created_at)}
                  </TD>
                  <TD className="tabular hidden whitespace-nowrap text-ink-soft md:table-cell">
                    {formatDateTime(s.updated_at)}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>

          {pageCount > 1 && (
            <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm text-ink-muted">
              <span className="tabular">
                {safePage * PAGE_SIZE + 1}–{Math.min(filtered.length, (safePage + 1) * PAGE_SIZE)}{' '}
                of {filtered.length.toLocaleString()}
              </span>
              <div className="flex items-center gap-1">
                <IconButton
                  label="Previous page"
                  size="sm"
                  disabled={safePage === 0}
                  onClick={() => setPage(safePage - 1)}
                >
                  <RiArrowLeftSLine size={18} />
                </IconButton>
                <span className="tabular px-1">
                  Page {safePage + 1} of {pageCount}
                </span>
                <IconButton
                  label="Next page"
                  size="sm"
                  disabled={safePage >= pageCount - 1}
                  onClick={() => setPage(safePage + 1)}
                >
                  <RiArrowRightSLine size={18} />
                </IconButton>
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => !removing && setConfirmOpen(false)}
        onConfirm={onRemoveAll}
        loading={removing}
        title="Remove all devices?"
        description={`All ${activeCount.toLocaleString()} devices stop receiving notifications until your site registers them again. Your users have to visit the site again for that to happen.`}
        confirmLabel="Remove all devices"
      />
    </Panel>
  );
};
