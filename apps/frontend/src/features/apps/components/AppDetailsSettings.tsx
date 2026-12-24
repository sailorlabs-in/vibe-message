import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { RiCheckLine, RiLockLine } from '@remixicon/react';
import {
  getApiErrorMessage,
  useGetAppQuery,
  useUpdateAppMutation,
  type UpdateAppRequest,
} from '@/store/api';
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
import { gsap, useGSAP, DUR, motion } from '@/lib/gsap';
import { type AppPermissions, isAppAccessError } from './AppDetailsShared';
import { AppDeliveryRules } from './AppDeliveryRules';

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
  const [updateApp] = useUpdateAppMutation();
  // Same cache entry as the screen: used to resync the role after a permission error.
  const { refetch: refetchApp } = useGetAppQuery(app.public_app_id);
  const root = useRef<HTMLDivElement>(null);
  const savedRef = useRef<HTMLSpanElement>(null);
  const [savedAt, setSavedAt] = useState(0);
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

  const { contextSafe } = useGSAP({ scope: root });

  // "Saved" pops in next to the button, then fades away.
  useGSAP(
    () => {
      if (!savedAt || !savedRef.current) {
        return;
      }
      const el = savedRef.current;
      if (motion.reduced()) {
        gsap.set(el, { opacity: 1 });
        gsap.set(el, { opacity: 0, delay: 1.6 });
        return;
      }
      gsap
        .timeline()
        .fromTo(
          el,
          { opacity: 0, scale: 0.6, y: 4 },
          { opacity: 1, scale: 1, y: 0, duration: DUR.enter, ease: 'back.out(2.2)' }
        )
        .to(el, { opacity: 0, y: -4, duration: DUR.exit, ease: 'power2.in' }, '+=1.4');
    },
    { scope: root, dependencies: [savedAt] }
  );

  // A rejected change rolls back; nudge the control so the snap back reads as "not saved".
  const shake = contextSafe((selector: string) => {
    const el = root.current?.querySelector(selector);
    if (!el || motion.reduced()) {
      return;
    }
    gsap.fromTo(
      el,
      { x: -4 },
      { x: 0, duration: DUR.story, ease: 'elastic.out(1.2, 0.3)', clearProps: 'transform' }
    );
  });

  const update = async (
    kind: Exclude<Busy, null>,
    data: UpdateAppRequest,
    success: string,
    failure: string
  ) => {
    setBusy(kind);
    try {
      // Optimistic: the detail and list caches change at once and roll back on error.
      await updateApp({ id: app.public_app_id, data }).unwrap();
      toast.success(success);
      return true;
    } catch (error) {
      if (isAppAccessError(error)) {
        toast.error(getApiErrorMessage(error, 'You no longer have permission to change this app.'));
        void refetchApp();
      } else {
        toast.error(getApiErrorMessage(error, failure));
      }
      shake(`[data-setting="${kind}"]`);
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
    const ok = await update(
      'details',
      { name: trimmed, description: description.trim() || undefined },
      'App updated',
      'Could not update the app. Try again.'
    );
    if (ok) {
      setSavedAt(Date.now());
    }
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
    <div ref={root} className="min-w-0 space-y-6">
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
              <div className="flex items-center justify-end gap-2" data-setting="details">
                <span
                  ref={savedRef}
                  aria-hidden
                  className="mr-auto inline-flex items-center gap-1 text-xs font-semibold text-ok opacity-0"
                >
                  <RiCheckLine size={14} />
                  Saved
                </span>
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
          <div data-setting="active">
            <Switch
              checked={app.is_active}
              onChange={onToggleActive}
              disabled={!perms.canEdit || busy === 'active'}
              label="Active"
              description="When off, the SDK cannot register devices and server pushes are rejected."
            />
          </div>

          <div data-setting="retention">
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
          </div>
        </PanelBody>
      </Panel>

      <AppDeliveryRules app={app} perms={perms} />
    </div>
  );
};
