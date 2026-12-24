import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { RiCheckLine, RiLockLine } from '@remixicon/react';
import { SdkLimits } from '@vibe-message/shared-constants';
import { getApiErrorMessage, useGetAppQuery, useUpdateAppMutation } from '@/store/api';
import type { AppWithStats } from '@/types';
import {
  Button,
  Field,
  Input,
  Panel,
  PanelBody,
  PanelHeader,
  Segmented,
  Switch,
} from '@/components/ui';
import { gsap, useGSAP, DUR, motion } from '@/lib/gsap';
import { type AppPermissions, isAppAccessError } from './AppDetailsShared';

const DEFAULT_START = '22:00';
const DEFAULT_END = '08:00';
const DEFAULT_CAP = '3';

interface RulesDraft {
  quietOn: boolean;
  start: string;
  end: string;
  capOn: boolean;
  cap: string;
}

type RulesErrors = Partial<Record<'start' | 'end' | 'cap', string>>;

const fromApp = (app: AppWithStats): RulesDraft => ({
  quietOn: !!(app.quiet_hours_start && app.quiet_hours_end),
  start: app.quiet_hours_start ?? DEFAULT_START,
  end: app.quiet_hours_end ?? DEFAULT_END,
  capOn: (app.frequency_cap_per_day ?? null) !== null,
  cap:
    (app.frequency_cap_per_day ?? null) !== null ? String(app.frequency_cap_per_day) : DEFAULT_CAP,
});

/** Compares only what would be saved (hidden values of a switched-off rule do not count). */
const saved = (d: RulesDraft) =>
  JSON.stringify([
    d.quietOn ? d.start : null,
    d.quietOn ? d.end : null,
    d.capOn ? d.cap.trim() : null,
  ]);

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** "10 h overnight" style summary of a quiet-hours window. */
function windowSummary(start: string, end: string): string | null {
  if (!SdkLimits.TIME_OF_DAY_PATTERN.test(start) || !SdkLimits.TIME_OF_DAY_PATTERN.test(end)) {
    return null;
  }
  const a = toMinutes(start);
  const b = toMinutes(end);
  if (a === b) {
    return null;
  }
  const length = (b - a + 24 * 60) % (24 * 60);
  const hours = Math.floor(length / 60);
  const mins = length % 60;
  const span = mins ? `${hours} h ${mins} min` : `${hours} h`;
  return `${span} every day${b < a ? ', across midnight' : ''}.`;
}

/**
 * Quiet hours and the daily frequency cap of one app. Both are evaluated per device in
 * the subscriber's own timezone by the worker. High-urgency pushes bypass both.
 */
export const AppDeliveryRules: React.FC<{ app: AppWithStats; perms: AppPermissions }> = ({
  app,
  perms,
}) => {
  const [updateApp, { isLoading: saving }] = useUpdateAppMutation();
  const { refetch: refetchApp } = useGetAppQuery(app.public_app_id);
  const [draft, setDraft] = useState<RulesDraft>(() => fromApp(app));
  const [errors, setErrors] = useState<RulesErrors>({});
  const [savedAt, setSavedAt] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const savedRef = useRef<HTMLSpanElement>(null);

  // Follow the stored values when they change (after a save, or another tab's update).
  const storedKey = saved(fromApp(app));
  useEffect(() => {
    setDraft(fromApp(app));
    setErrors({});
    // Only when the stored rules change, not on every app refetch.
  }, [storedKey]);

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

  const readOnly = !perms.canEdit;
  const disabled = readOnly || saving;
  const dirty = saved(draft) !== saved(fromApp(app));

  const set = (patch: Partial<RulesDraft>, clear: (keyof RulesErrors)[] = []) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    if (clear.length) {
      setErrors((prev) => {
        const next = { ...prev };
        clear.forEach((k) => delete next[k]);
        return next;
      });
    }
  };

  const validate = (): RulesErrors => {
    const next: RulesErrors = {};
    if (draft.quietOn) {
      if (!SdkLimits.TIME_OF_DAY_PATTERN.test(draft.start)) {
        next.start = 'Enter a time like 22:00';
      }
      if (!SdkLimits.TIME_OF_DAY_PATTERN.test(draft.end)) {
        next.end = 'Enter a time like 08:00';
      } else if (draft.start === draft.end) {
        next.end = 'Pick an end time different from the start';
      }
    }
    if (draft.capOn) {
      const n = Number(draft.cap.trim());
      if (!Number.isInteger(n) || n < 1 || n > SdkLimits.MAX_FREQUENCY_CAP_PER_DAY) {
        next.cap = `Enter a whole number from 1 to ${SdkLimits.MAX_FREQUENCY_CAP_PER_DAY}`;
      }
    }
    return next;
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled) {
      return;
    }
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length) {
      return;
    }
    try {
      await updateApp({
        id: app.public_app_id,
        data: {
          quiet_hours_start: draft.quietOn ? draft.start : null,
          quiet_hours_end: draft.quietOn ? draft.end : null,
          frequency_cap_per_day: draft.capOn ? Number(draft.cap.trim()) : null,
        },
      }).unwrap();
      toast.success('Delivery rules saved');
      setSavedAt(Date.now());
    } catch (error) {
      if (isAppAccessError(error)) {
        toast.error(getApiErrorMessage(error, 'You no longer have permission to change this app.'));
        void refetchApp();
      } else {
        toast.error(getApiErrorMessage(error, 'Could not save the delivery rules. Try again.'));
      }
    }
  };

  const readOnlyReason = perms.isInternal
    ? 'The built-in notifications app cannot be edited.'
    : perms.isViewer
      ? 'Viewers can read delivery rules but not change them.'
      : null;
  const summary = draft.quietOn ? windowSummary(draft.start, draft.end) : null;

  return (
    <div ref={root}>
      <Panel>
        <PanelHeader
          title="Delivery rules"
          description="Applied per device, in each subscriber's local time. High-urgency pushes skip them."
        />
        <form onSubmit={onSave} noValidate>
          <PanelBody className="space-y-5">
            <div className="space-y-3">
              <Switch
                checked={draft.quietOn}
                onChange={(v) => set({ quietOn: v }, ['start', 'end'])}
                disabled={disabled}
                label="Quiet hours"
                description="Pushes due in this window wait and go out when it ends, in each subscriber's local time."
              />
              {draft.quietOn && (
                <>
                  <div className="grid max-w-sm grid-cols-2 gap-3">
                    <Field label="From" error={errors.start}>
                      {(p) => (
                        <Input
                          {...p}
                          type="time"
                          value={draft.start}
                          onChange={(e) => set({ start: e.target.value }, ['start', 'end'])}
                          disabled={disabled}
                          required
                        />
                      )}
                    </Field>
                    <Field label="Until" error={errors.end}>
                      {(p) => (
                        <Input
                          {...p}
                          type="time"
                          value={draft.end}
                          onChange={(e) => set({ end: e.target.value }, ['end'])}
                          disabled={disabled}
                          required
                        />
                      )}
                    </Field>
                  </div>
                  {summary && <p className="tabular text-xs text-ink-muted">{summary}</p>}
                </>
              )}
            </div>

            <div className="space-y-3 border-t border-line pt-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">Frequency cap</p>
                  <p className="text-xs text-ink-muted">
                    Most notifications one device gets per local day. Extra ones are skipped and
                    show as skipped in History.
                  </p>
                </div>
                <Segmented
                  label="Frequency cap"
                  size="sm"
                  value={draft.capOn ? 'on' : 'off'}
                  onChange={(v) => !disabled && set({ capOn: v === 'on' }, ['cap'])}
                  options={[
                    { value: 'off', label: 'Off' },
                    { value: 'on', label: 'Limit' },
                  ]}
                />
              </div>
              {draft.capOn && (
                <Field label="Per device per day" error={errors.cap} className="max-w-[12rem]">
                  {(p) => (
                    <Input
                      {...p}
                      type="number"
                      min={1}
                      max={SdkLimits.MAX_FREQUENCY_CAP_PER_DAY}
                      step={1}
                      inputMode="numeric"
                      value={draft.cap}
                      onChange={(e) => set({ cap: e.target.value }, ['cap'])}
                      disabled={disabled}
                      className="tabular"
                    />
                  )}
                </Field>
              )}
            </div>

            {readOnlyReason ? (
              <p className="inline-flex items-center gap-1 text-xs text-ink-muted">
                <RiLockLine size={13} aria-hidden />
                {readOnlyReason}
              </p>
            ) : (
              <div className="flex items-center justify-end gap-2">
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
                    disabled={saving}
                    onClick={() => {
                      setDraft(fromApp(app));
                      setErrors({});
                    }}
                  >
                    Discard
                  </Button>
                )}
                <Button type="submit" size="sm" disabled={!dirty} loading={saving}>
                  Save rules
                </Button>
              </div>
            )}
          </PanelBody>
        </form>
      </Panel>
    </div>
  );
};
