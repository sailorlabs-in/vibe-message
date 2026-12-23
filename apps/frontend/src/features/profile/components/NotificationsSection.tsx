import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { RiNotification3Line, RiNotificationOffLine } from '@remixicon/react';
import { useAuth } from '@/context/AuthContext';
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

const supported = () => typeof window !== 'undefined' && 'Notification' in window;

/** The browser-push state of this device, as one label + tone. */
export function useBrowserPushState(): { label: string; tone: Tone } {
  const { permissionStatus, isRegistered } = useNotifications();
  if (permissionStatus === 'denied') {
    return { label: 'Blocked', tone: 'bad' };
  }
  if (permissionStatus === 'granted') {
    return isRegistered ? { label: 'On', tone: 'ok' } : { label: 'Not registered', tone: 'signal' };
  }
  return { label: 'Off', tone: 'neutral' };
}

export const NotificationsSection: React.FC = () => {
  const { user } = useAuth();
  const {
    permissionStatus,
    isRegistered,
    requestPermission,
    initializeNotifications,
    unregisterNotifications,
  } = useNotifications();
  const state = useBrowserPushState();
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>, success?: string) => {
    setBusy(true);
    try {
      await fn();
      if (success) {
        toast.success(success);
      }
    } finally {
      setBusy(false);
    }
  };

  const granted = permissionStatus === 'granted';
  const denied = permissionStatus === 'denied';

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
        {denied ? (
          <Callout tone="bad" title="Notifications are blocked in this browser">
            {supported()
              ? 'Open the site settings from the padlock in the address bar, allow notifications, then reload this page.'
              : 'This browser does not support web push. Try a current version of Chrome, Edge, Firefox or Safari.'}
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

        <CopyField
          label="External user id"
          value={user?.email ?? ''}
          hint="This browser is registered on the internal Admin Panel Notifications app under your email, so the platform can push to you."
        />
      </PanelBody>
      <SectionFooter>
        {!granted && (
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
            onClick={() => run(initializeNotifications)}
            loading={busy}
          >
            Register this browser
          </Button>
        )}
        {granted && isRegistered && (
          <Button
            variant="secondary"
            icon={<RiNotificationOffLine size={16} />}
            onClick={() => run(unregisterNotifications, 'Browser unregistered')}
            loading={busy}
          >
            Unregister this browser
          </Button>
        )}
      </SectionFooter>
    </Panel>
  );
};
