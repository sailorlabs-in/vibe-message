import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { RiAppsLine, RiArrowLeftSLine, RiSendPlaneLine } from '@remixicon/react';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { clearSelectedApp, fetchAppById } from '@/store/slices/appsSlice';
import { systemService } from '@/utils/systemService';
import {
  Badge,
  Button,
  ButtonLink,
  EmptyState,
  PageHeader,
  Skeleton,
  StatusBadge,
  Tabs,
  type TabItem,
} from '@/components/ui';
import { PushComposer } from './PushComposer';
import { NotificationHistory } from './NotificationHistory';
import { DripCampaigns } from './DripCampaigns';
import { Members } from './Members';
import { Subscribers } from './Subscribers';
import { AppDetailsOverview } from './AppDetailsOverview';
import {
  type AppDetailsTab,
  ROLE_LABEL,
  getAppPermissions,
  isAppDetailsTab,
  rejectedMessage,
} from './AppDetailsShared';

type LoadState = { status: 'loading' } | { status: 'ready' } | { status: 'error'; message: string };

const BackLink: React.FC = () => (
  <Link
    to="/apps"
    className="inline-flex items-center gap-0.5 rounded-control text-sm font-semibold text-ink-muted transition-colors hover:text-ink"
  >
    <RiArrowLeftSLine size={18} aria-hidden />
    Apps
  </Link>
);

const AppDetailsLoading: React.FC = () => (
  <div aria-busy="true" aria-label="Loading app">
    <div className="mb-8 space-y-3">
      <Skeleton className="h-4 w-16" />
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-4 w-80 max-w-full" />
    </div>
    <Skeleton className="mb-6 h-11 w-full" />
    <Skeleton className="mb-6 h-24 w-full rounded-panel" />
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Skeleton className="h-72 rounded-panel" />
      <Skeleton className="h-72 rounded-panel" />
    </div>
  </div>
);

export const AppDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const app = useAppSelector((s) => s.apps.selectedApp);
  const user = useAppSelector((s) => s.auth.user);
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [globalRetention, setGlobalRetention] = useState<number | null>(null);
  const [params, setParams] = useSearchParams();

  const rawTab = params.get('tab');
  const tab: AppDetailsTab = isAppDetailsTab(rawTab) ? rawTab : 'overview';

  const selectTab = useCallback(
    (next: AppDetailsTab) => {
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          if (next === 'overview') {
            p.delete('tab');
          } else {
            p.set('tab', next);
          }
          return p;
        },
        { replace: true }
      );
    },
    [setParams]
  );

  const loadApp = useCallback(async () => {
    if (!id) {
      return;
    }
    setLoad({ status: 'loading' });
    const result = await dispatch(fetchAppById(id));
    if (fetchAppById.fulfilled.match(result)) {
      setLoad({ status: 'ready' });
    } else {
      setLoad({
        status: 'error',
        message: rejectedMessage(result.payload, 'Could not load this app. Try again.'),
      });
    }
  }, [dispatch, id]);

  useEffect(() => {
    void loadApp();
    return () => {
      dispatch(clearSelectedApp());
    };
  }, [loadApp, dispatch]);

  useEffect(() => {
    systemService
      .getSettings()
      .then((s) => setGlobalRetention(s.default_retention_days))
      .catch(() => setGlobalRetention(null));
  }, []);

  // Only trust the stored app once it is the one in the URL.
  const current = app && app.public_app_id === id ? app : null;

  if (!current) {
    if (load.status === 'error') {
      return (
        <>
          <PageHeader title="App unavailable" back={<BackLink />} />
          <EmptyState
            icon={<RiAppsLine size={22} />}
            title="This app could not be opened"
            description={`${load.message} It may have been deleted, or you no longer have access.`}
            action={
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => void loadApp()}>
                  Try again
                </Button>
                <ButtonLink to="/apps" variant="ghost">
                  Back to apps
                </ButtonLink>
              </div>
            }
          />
        </>
      );
    }
    return <AppDetailsLoading />;
  }

  const perms = getAppPermissions(current, user);
  const appId = current.public_app_id;

  const tabs: Array<TabItem<AppDetailsTab>> = [
    { id: 'overview', label: 'Overview' },
    { id: 'members', label: 'Members' },
    { id: 'subscribers', label: 'Subscribers', count: current.device_count },
    { id: 'push', label: 'Send push' },
    { id: 'drip', label: 'Drip campaigns' },
    { id: 'history', label: 'History' },
    { id: 'scheduled', label: 'Scheduled' },
  ];

  return (
    <>
      <PageHeader
        back={<BackLink />}
        title={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="min-w-0 break-words">{current.name}</span>
            <span className="flex items-center gap-2">
              <StatusBadge status={current.is_active ? 'ACTIVE' : 'INACTIVE'} />
              {perms.role && <Badge tone="primary">{ROLE_LABEL[perms.role]}</Badge>}
            </span>
          </span>
        }
        description={current.description || undefined}
        actions={
          perms.canOperate && tab !== 'push' ? (
            <Button icon={<RiSendPlaneLine size={16} />} onClick={() => selectTab('push')}>
              Send notification
            </Button>
          ) : undefined
        }
      />

      <Tabs label="App sections" tabs={tabs} value={tab} onChange={selectTab} className="mb-6" />

      <div role="tabpanel" aria-label={tabs.find((t) => t.id === tab)?.label as string}>
        {tab === 'overview' && (
          <AppDetailsOverview app={current} perms={perms} globalRetention={globalRetention} />
        )}
        {tab === 'members' && <Members appId={appId} />}
        {tab === 'subscribers' && <Subscribers appId={appId} />}
        {tab === 'push' && <PushComposer appId={appId} />}
        {tab === 'drip' && <DripCampaigns appId={appId} />}
        {tab === 'history' && <NotificationHistory appId={appId} />}
        {tab === 'scheduled' && <NotificationHistory appId={appId} isScheduled />}
      </div>
    </>
  );
};
