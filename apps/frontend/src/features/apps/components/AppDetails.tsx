import React, { useCallback, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { skipToken } from '@reduxjs/toolkit/query/react';
import { RiAppsLine, RiArrowLeftSLine, RiSendPlaneLine } from '@remixicon/react';
import { useAppSelector } from '@/store/store';
import { getApiErrorMessage, useGetAppQuery, useGetSystemSettingsQuery } from '@/store/api';
import {
  Badge,
  Button,
  ButtonLink,
  Callout,
  EmptyState,
  LoadingBlock,
  PageHeader,
  Spinner,
  StatusBadge,
  Tabs,
  type TabItem,
} from '@/components/ui';
import { gsap, useGSAP, DUR, motion } from '@/lib/gsap';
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
  isAppAccessError,
  isAppDetailsTab,
  isAppGoneError,
} from './AppDetailsShared';

const BackLink: React.FC = () => (
  <Link
    to="/apps"
    className="inline-flex items-center gap-0.5 rounded-control text-sm font-semibold text-ink-muted transition-colors hover:text-ink"
  >
    <RiArrowLeftSLine size={18} aria-hidden />
    Apps
  </Link>
);

export const AppDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const user = useAppSelector((s) => s.auth.user);
  const [params, setParams] = useSearchParams();

  const { currentData, error, isError, isFetching, refetch } = useGetAppQuery(id ?? skipToken);
  // Default retention is only shown as a hint, so a failed request just hides the number.
  const { data: settings } = useGetSystemSettingsQuery();
  const globalRetention = settings?.default_retention_days ?? null;

  const statusRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const prevActive = useRef<{ id: string; active: boolean } | null>(null);
  const prevTab = useRef<AppDetailsTab | null>(null);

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

  // Only trust cached data once it is the app in the URL.
  const current = currentData && currentData.public_app_id === id ? currentData : null;

  // Turning the app on or off pops the header status badge (the change is optimistic,
  // so it lands the moment the switch flips).
  useGSAP(
    () => {
      if (!current) {
        return;
      }
      const prev = prevActive.current;
      prevActive.current = { id: current.public_app_id, active: current.is_active };
      if (
        !prev ||
        prev.id !== current.public_app_id ||
        prev.active === current.is_active ||
        !statusRef.current ||
        motion.reduced()
      ) {
        return;
      }
      gsap.fromTo(
        statusRef.current,
        { scale: 0.72, opacity: 0.4 },
        {
          scale: 1,
          opacity: 1,
          duration: DUR.enter + 0.1,
          ease: 'back.out(2.4)',
          clearProps: 'transform,opacity',
        }
      );
    },
    { dependencies: [current?.public_app_id, current?.is_active] }
  );

  // Switching tabs crossfades the panel content up into place.
  useGSAP(
    () => {
      const prev = prevTab.current;
      prevTab.current = tab;
      if (prev === null || prev === tab || !panelRef.current || motion.reduced()) {
        return;
      }
      gsap.fromTo(
        panelRef.current,
        { opacity: 0, y: 10 },
        {
          opacity: 1,
          y: 0,
          duration: DUR.enter,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }
      );
    },
    { dependencies: [tab, !!current] }
  );

  if (!current) {
    if (isError && !isFetching) {
      const gone = isAppGoneError(error);
      const denied = isAppAccessError(error);
      return (
        <>
          <PageHeader title="App unavailable" back={<BackLink />} />
          <EmptyState
            icon={<RiAppsLine size={22} />}
            title={
              gone
                ? 'This app no longer exists'
                : denied
                  ? 'You no longer have access to this app'
                  : 'This app could not be opened'
            }
            description={
              gone
                ? 'It may have been deleted by its owner.'
                : denied
                  ? 'The owner may have removed you or changed your role.'
                  : `${getApiErrorMessage(error, 'Could not load this app.')} Try again in a moment.`
            }
            action={
              <div className="flex flex-wrap gap-2">
                {!gone && !denied && (
                  <Button variant="secondary" onClick={() => void refetch()}>
                    Try again
                  </Button>
                )}
                <ButtonLink to="/apps" variant={gone || denied ? 'secondary' : 'ghost'}>
                  Back to apps
                </ButtonLink>
              </div>
            }
          />
        </>
      );
    }
    return <LoadingBlock label="Loading app" />;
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
              <span ref={statusRef} className="inline-flex">
                <StatusBadge status={current.is_active ? 'ACTIVE' : 'INACTIVE'} />
              </span>
              {perms.role && <Badge tone="primary">{ROLE_LABEL[perms.role]}</Badge>}
              {isFetching && (
                <Spinner size={14} className="text-ink-muted" label="Refreshing app" />
              )}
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

      {isError && !isFetching && (
        <Callout
          tone="bad"
          title="This app could not be refreshed"
          className="mb-6"
          action={
            <Button variant="secondary" size="sm" onClick={() => void refetch()}>
              Retry
            </Button>
          }
        >
          {isAppGoneError(error)
            ? 'It may have been deleted. What you see is the last copy that loaded.'
            : isAppAccessError(error)
              ? 'Your access may have changed. What you see is the last copy that loaded.'
              : getApiErrorMessage(error, 'Showing the last copy that loaded.')}
        </Callout>
      )}

      <Tabs label="App sections" tabs={tabs} value={tab} onChange={selectTab} className="mb-6" />

      <div
        ref={panelRef}
        role="tabpanel"
        aria-label={tabs.find((t) => t.id === tab)?.label as string}
      >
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
