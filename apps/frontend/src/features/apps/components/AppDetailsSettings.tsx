import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { RiLockLine } from '@remixicon/react';
import { useAppDispatch } from '@/store/store';
import { updateExistingApp } from '@/store/slices/appsSlice';
import type { AppWithStats } from '@/types';
import {
  Button,
  Field,
  Input,
  Panel,
  PanelBody,
  PanelHeader,
  Select,
  Switch,
  Textarea,
} from '@/components/ui';
import { type AppPermissions, rejectedMessage } from './AppDetailsShared';

const RETENTION_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 1, label: '1 day' },
  { value: 2, label: '2 days' },
  { value: 7, label: '1 week' },
  { value: 14, label: '2 weeks' },
  { value: 30, label: '1 month' },
];

type Busy = null | 'details' | 'active' | 'retention';

export const AppDetailsSettings: React.FC<{
  app: AppWithStats;
  perms: AppPermissions;
  /** `default_retention_days` from system settings; null while unknown. */
  globalRetention: number | null;
}> = ({ app, perms, globalRetention }) => {
  const dispatch = useAppDispatch();
  const [name, setName] = useState(app.name);
  const [description, setDescription] = useState(app.description ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);

  // Follow the stored app when it changes (after save, or another tab's update).
  useEffect(() => {
    setName(app.name);
    setDescription(app.description ?? '');
  }, [app.name, app.description]);

  const dirty = name !== app.name || description !== (app.description ?? '');

  const update = async (
    kind: Exclude<Busy, null>,
    data: Parameters<typeof updateExistingApp>[0]['data'],
    success: string,
    failure: string
  ) => {
    setBusy(kind);
    try {
      const result = await dispatch(updateExistingApp({ id: app.public_app_id, data }));
      if (updateExistingApp.fulfilled.match(result)) {
        toast.success(success);
        return true;
      }
      toast.error(rejectedMessage(result.payload, failure));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const onSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Enter a name for the app.');
      return;
    }
    setNameError(null);
    await update(
      'details',
      { name: trimmed, description: description.trim() || undefined },
      'App updated',
      'Could not update the app. Try again.'
    );
  };

  const onToggleActive = (next: boolean) =>
    update(
      'active',
      { is_active: next },
      next ? 'App activated' : 'App deactivated',
      'Could not change the app status. Try again.'
    );

  const onRetention = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const v = e.target.value;
    void update(
      'retention',
      { retention_days: v === 'default' ? null : parseInt(v, 10) },
      'Retention updated',
      'Could not update retention. Try again.'
    );
  };

  const readOnlyReason = perms.isInternal
    ? 'The built-in notifications app cannot be edited.'
    : perms.isViewer
      ? 'Viewers can read settings but not change them.'
      : null;

  const retentionReason = readOnlyReason
    ? readOnlyReason
    : !perms.canChangeRetention
      ? 'A super admin controls retention for your account.'
      : null;

  const retentionOptions =
    app.retention_days !== null && !RETENTION_OPTIONS.some((o) => o.value === app.retention_days)
      ? [
          ...RETENTION_OPTIONS,
          { value: app.retention_days, label: `${app.retention_days} days` },
        ].sort((a, b) => a.value - b.value)
      : RETENTION_OPTIONS;

  return (
    <Panel>
      <PanelHeader
        title="Settings"
        description={readOnlyReason ?? 'Changes apply as soon as you save them.'}
      />
      <form onSubmit={onSaveDetails} noValidate>
        <PanelBody className="space-y-4">
          <Field label="Name" error={nameError}>
            {(p) => (
              <Input
                {...p}
                value={name}
                maxLength={120}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) {
                    setNameError(null);
                  }
                }}
                disabled={!perms.canEdit || busy === 'details'}
              />
            )}
          </Field>
          <Field label="Description" aside="Optional">
            {(p) => (
              <Textarea
                {...p}
                rows={3}
                value={description}
                placeholder="What sends notifications from this app"
                onChange={(e) => setDescription(e.target.value)}
                disabled={!perms.canEdit || busy === 'details'}
              />
            )}
          </Field>
          {perms.canEdit && (
            <div className="flex justify-end gap-2">
              {dirty && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setName(app.name);
                    setDescription(app.description ?? '');
                    setNameError(null);
                  }}
                  disabled={busy === 'details'}
                >
                  Discard
                </Button>
              )}
              <Button type="submit" size="sm" disabled={!dirty} loading={busy === 'details'}>
                Save changes
              </Button>
            </div>
          )}
        </PanelBody>
      </form>

      <PanelBody className="space-y-5 border-t border-line">
        <Switch
          checked={app.is_active}
          onChange={onToggleActive}
          disabled={!perms.canEdit || busy === 'active'}
          label="Active"
          description="When off, the SDK cannot register devices and server pushes are rejected."
        />

        <Field
          label="Delete notifications after"
          hint={
            retentionReason ? (
              <span className="inline-flex items-center gap-1">
                <RiLockLine size={13} aria-hidden />
                {retentionReason}
              </span>
            ) : (
              'Notifications and their delivery logs older than this are removed every night.'
            )
          }
        >
          {(p) => (
            <Select
              {...p}
              value={app.retention_days === null ? 'default' : String(app.retention_days)}
              onChange={onRetention}
              disabled={!!retentionReason || busy === 'retention'}
            >
              <option value="default">
                {globalRetention === null
                  ? 'Platform default'
                  : `Platform default (${globalRetention} days)`}
              </option>
              {retentionOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </PanelBody>
    </Panel>
  );
};
