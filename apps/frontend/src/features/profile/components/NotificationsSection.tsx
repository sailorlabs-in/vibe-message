import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { RiNotification3Line, RiNotificationOffLine, RiSmartphoneLine } from '@remixicon/react';
import { getInstallState, type PreferenceCategory } from 'vibe-message';
import { VibePreferenceCenter } from 'vibe-message/react';
import { useAuth } from '@/context/AuthContext';
import { DashboardVibe } from '@/features/notifications/components/DashboardVibe';
import { useNotifications } from '@/features/notifications/context/NotificationContext';
import {
  Badge,
  Button,
  Callout,
  CopyField,
  Panel,
  PanelBody,
  PanelHeader,
  type Tone,
} from '@/components/ui';
import { SectionFooter } from './SectionFooter';

/** The browser-push state of this device, as one label + tone. */
export function useBrowserPushState(): { label: string; tone: Tone } {
  const { permissionStatus, isRegistered } = useNotifications();
  if (permissionStatus === 'denied') {
    return { label: 'Blocked', tone: 'bad' };
  }
  if (permissionStatus === 'unsupported') {
    return { label: 'Unavailable', tone: 'neutral' };
  }
  if (permissionStatus === 'granted') {
    return isRegistered ? { label: 'On', tone: 'ok' } : { label: 'Not registered', tone: 'signal' };
  }
  return { label: 'Off', tone: 'neutral' };
}

/** Alerts have no topics to choose from; the preference center only offers the pause. */
const NO_CATEGORIES: PreferenceCategory[] = [];

export const NotificationsSection: React.FC = () => {
  const { user } = useAuth();
  const {
    client,
    permissionStatus,
    isRegistered,
    requestPermission,
    registerBrowser,
    unregisterBrowser,
  } = useNotifications();
  const state = useBrowserPushState();
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const granted = permissionStatus === 'granted';
  const denied = permissionStatus === 'denied';
  const unsupported = permissionStatus === 'unsupported';
  // iPhone and iPad only offer web push to sites opened from the Home Screen.
  const needsInstall = unsupported && getInstallState().needsInstallForPush;

  const turnOff = async () => {
    if (await unregisterBrowser()) {
      toast.success('Browser unregistered');
    }
  };

  return (
    <Panel>
      <PanelHeader
        title="Browser notifications"
        description="Get account alerts, warnings and cron job failures as push notifications in this browser."
        actions={
          <Badge tone={state.tone} dot>
            {state.label}
          </Badge>
        }
      />
      <PanelBody className="space-y-5">
        {needsInstall ? (
          <Callout tone="signal" title="Add Vibe Message to your Home Screen first">
            On iPhone and iPad, notifications only work when the dashboard is opened from the Home
            Screen.
          </Callout>
        ) : unsupported ? (
          <Callout tone="bad" title="This browser does not support web push">
            Try a current version of Chrome, Edge, Firefox or Safari.
          </Callout>
        ) : denied ? (
          <Callout tone="bad" title="Notifications are blocked in this browser">
            Open the site settings from the padlock in the address bar, allow notifications, then
            reload this page.
          </Callout>
        ) : granted && isRegistered ? (
          <Callout tone="ok" title="This browser is registered">
            Alerts arrive here even when the dashboard is closed.
          </Callout>
        ) : granted ? (
          <Callout tone="signal" title="Permission granted, browser not registered">
            Register this browser to start receiving alerts.
          </Callout>
        ) : (
          <p className="max-w-prose text-sm text-ink-soft">
            Your browser will ask for permission. You can turn it off again here at any time.
          </p>
        )}

        {granted && isRegistered && (
          <DashboardVibe>
            <VibePreferenceCenter categories={NO_CATEGORIES} title="Pause alerts" />
            <p className="mt-2 max-w-prose text-xs text-ink-muted">
              Alerts sent while this browser is paused are skipped, not delivered later.
            </p>
          </DashboardVibe>
        )}

        <CopyField
          label="External user id"
          value={user?.email ?? ''}
          hint="This browser is registered on the internal Admin Panel Notifications app under your email, so the platform can push to you."
        />
      </PanelBody>
      <SectionFooter>
        {needsInstall && (
          <Button
            icon={<RiSmartphoneLine size={16} />}
            onClick={() =>
              client?.showInstallGuide({ title: 'Add Vibe Message to your Home Screen' })
            }
            disabled={!client}
          >
            Show me how
          </Button>
        )}
        {!granted && !unsupported && (
          <Button
            icon={<RiNotification3Line size={16} />}
            onClick={() => run(requestPermission)}
            loading={busy}
            disabled={denied}
          >
            Allow notifications
          </Button>
        )}
        {granted && !isRegistered && (
          <Button
            icon={<RiNotification3Line size={16} />}
            onClick={() => run(registerBrowser)}
            loading={busy}
          >
            Register this browser
          </Button>
        )}
        {granted && isRegistered && (
          <Button
            variant="secondary"
            icon={<RiNotificationOffLine size={16} />}
            onClick={() => run(turnOff)}
            loading={busy}
          >
            Unregister this browser
          </Button>
        )}
      </SectionFooter>
    </Panel>
  );
};
