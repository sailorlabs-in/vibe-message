import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  getApiErrorMessage,
  isCancelledError,
  useClearAppNotificationsMutation,
  useDeleteAppMutation,
  useGetAppQuery,
  useRotateAppSecretMutation,
  useUnregisterAppDevicesMutation,
} from '@/store/api';
import type { AppWithStats } from '@/types';
import { Button, ConfirmDialog, Field, Input, Panel, PanelHeader } from '@/components/ui';
import { type AppPermissions, isAppAccessError, isAppGoneError } from './AppDetailsShared';

type Action = 'rotate' | 'devices' | 'notifications' | 'delete';

interface Row {
  id: Action;
  title: string;
  description: string;
  button: string;
  allowed: boolean;
  /** Why the button is disabled. */
  reason: string;
}

export const AppDetailsDangerZone: React.FC<{
  app: AppWithStats;
  perms: AppPermissions;
}> = ({ app, perms }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState<Action | null>(null);
  // Keeps the dialog's copy while it animates out.
  const [shown, setShown] = useState<Action>('rotate');
  const [busy, setBusy] = useState(false);
  const [typedName, setTypedName] = useState('');
  const id = app.public_app_id;
  const [rotateSecret] = useRotateAppSecretMutation();
  const [unregisterDevices] = useUnregisterAppDevicesMutation();
  const [clearNotifications] = useClearAppNotificationsMutation();
  const [deleteApp] = useDeleteAppMutation();
  const { refetch: refetchApp } = useGetAppQuery(id);

  const ownerOnly = perms.isInternal
    ? 'The built-in notifications app is protected.'
    : 'Only the app owner can do this.';
  const viewerReason = 'Viewers cannot change this app.';

  const rows: Row[] = [
    {
      id: 'rotate',
      title: 'Rotate secret key',
      description:
        'Issues a new secret key. Servers using the current key stop sending until you update them.',
      button: 'Rotate secret',
      allowed: perms.canRotate,
      reason: ownerOnly,
    },
    {
      id: 'devices',
      title: 'Remove all devices',
      description: `Unregisters all ${app.device_count.toLocaleString()} devices. They receive nothing until your site registers them again.`,
      button: 'Remove all devices',
      allowed: perms.canOperate && app.device_count > 0,
      reason: perms.canOperate ? 'There are no devices to remove.' : viewerReason,
    },
    {
      id: 'notifications',
      title: 'Clear notification history',
      description: 'Deletes every notification and its delivery logs, including scheduled ones.',
      button: 'Clear notifications',
      allowed: perms.canOperate && app.notification_count > 0,
      reason: perms.canOperate ? 'There are no notifications to clear.' : viewerReason,
    },
    {
      id: 'delete',
      title: 'Delete app',
      description: 'Deletes the app with its keys, devices, notifications and drip campaign.',
      button: 'Delete app',
      allowed: perms.canDelete,
      reason: ownerOnly,
    },
  ];

  const close = () => {
    if (busy) {
      return;
    }
    setOpen(null);
    setTypedName('');
  };

  const failureCopy: Record<Action, string> = {
    rotate: 'Could not rotate the secret key. Try again.',
    devices: 'Could not remove the devices. Try again.',
    notifications: 'Could not clear notifications. Try again.',
    delete: 'Could not delete the app. Try again.',
  };

  const run = async () => {
    if (!open) {
      return;
    }
    const action = open;
    setBusy(true);
    try {
      if (action === 'rotate') {
        // The new secret is written into the cache; the credentials panel scrambles to it.
        await rotateSecret(id).unwrap();
        toast.success('Secret key rotated');
      } else if (action === 'devices') {
        // Invalidates the app (device count) and its subscribers.
        await unregisterDevices(id).unwrap();
        toast.success('All devices removed');
      } else if (action === 'notifications') {
        // Invalidates the app (notification count), history and delivery logs.
        await clearNotifications(id).unwrap();
        toast.success('Notification history cleared');
      } else {
        // Removes the app from every cached list, so /apps is up to date at once.
        await deleteApp(id).unwrap();
        toast.success('App deleted');
        navigate('/apps');
        return;
      }
      setOpen(null);
      setTypedName('');
    } catch (error) {
      if (isCancelledError(error)) {
        return;
      }
      if (isAppGoneError(error)) {
        toast.error('This app no longer exists.');
        navigate('/apps');
        return;
      }
      toast.error(getApiErrorMessage(error, failureCopy[action]));
      if (isAppAccessError(error)) {
        // The role may have changed: reload it so the buttons match what is allowed.
        setOpen(null);
        void refetchApp();
      }
    } finally {
      setBusy(false);
    }
  };

  const current = rows.find((r) => r.id === shown) ?? rows[0];
  const dialogCopy: Record<Action, { title: string; description: React.ReactNode }> = {
    rotate: {
      title: 'Rotate the secret key?',
      description:
        'The current secret key stops working right away. Update every server that sends pushes for this app with the new key.',
    },
    devices: {
      title: 'Remove all devices?',
      description: `All ${app.device_count.toLocaleString()} devices of ${app.name} stop receiving notifications until your site registers them again.`,
    },
    notifications: {
      title: 'Clear notification history?',
      description:
        'Every notification and delivery log for this app is deleted, and scheduled notifications will not be sent. This cannot be undone.',
    },
    delete: {
      title: 'Delete this app?',
      description: (
        <>
          <span className="font-semibold text-ink">{app.name}</span> is deleted with its keys,
          devices, notifications and drip campaign. Sites using its keys stop working. This cannot
          be undone.
        </>
      ),
    },
  };

  return (
    <Panel className="border-bad/30">
      <PanelHeader
        title="Danger zone"
        description="These actions affect live devices and servers. Each one asks before it runs."
      />
      <ul className="divide-y divide-line">
        {rows.map((row) => (
          <li
            key={row.id}
            className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">{row.title}</p>
              <p className="mt-0.5 max-w-prose text-sm text-ink-muted">
                {row.allowed ? row.description : row.reason}
              </p>
            </div>
            <Button
              variant={row.id === 'delete' ? 'danger' : 'secondary'}
              size="sm"
              disabled={!row.allowed}
              onClick={() => {
                setShown(row.id);
                setOpen(row.id);
              }}
            >
              {row.button}
            </Button>
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={open !== null}
        onClose={close}
        onConfirm={run}
        loading={busy}
        title={dialogCopy[shown].title}
        description={dialogCopy[shown].description}
        confirmLabel={current.button}
        variant="danger"
        confirmDisabled={shown === 'delete' && typedName.trim() !== app.name}
      >
        {shown === 'delete' && (
          <Field label={`Type ${app.name} to confirm`}>
            {(p) => (
              <Input
                {...p}
                value={typedName}
                autoComplete="off"
                onChange={(e) => setTypedName(e.target.value)}
                disabled={busy}
              />
            )}
          </Field>
        )}
      </ConfirmDialog>
    </Panel>
  );
};
