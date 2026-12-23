import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { RiSendPlaneLine, RiTimeLine } from '@remixicon/react';
import ApiRequest from '@/utils/ApiRequest';
import { useAppSelector } from '@/store/store';
import {
  Button,
  Callout,
  Field,
  Input,
  Segmented,
  Switch,
  Textarea,
  PanelHeader,
} from '@/components/ui';
import { PushPreview, type PushReceipt } from './PushPreview';
import { PushIconPicker, type PushIconMode } from './PushIconPicker';
import {
  formatPushDateTime,
  isCancelled,
  isHttpUrl,
  parseUserIds,
  pushErrorMessage,
  relativeTime,
} from './PushUtils';

interface PushComposerProps {
  appId: string;
}

type TargetType = 'all' | 'specific';
type DeliveryMode = 'immediate' | 'scheduled';
type TimezoneMode = 'local' | 'utc';
type FieldKey = 'title' | 'icon' | 'image' | 'clickAction' | 'customData' | 'userIds' | 'schedule';

interface DeviceRow {
  external_user_id: string;
  is_active: boolean;
}

interface PushRequestBody {
  notification: {
    title: string;
    body?: string;
    icon?: string;
    image?: string;
    click_action?: string;
    data?: unknown;
    silent?: boolean;
  };
  targets?: { externalUserIds: string[] };
  scheduledAt?: string;
}

const today = () => new Date().toLocaleDateString('en-CA');
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'your time zone';

/** Date + "HH:MM" read as local time or as UTC, exactly as the dashboard always has. */
function resolveSchedule(date: string, time: string, tz: TimezoneMode): Date | null {
  if (!date || !time) {
    return null;
  }
  const [year, month, day] = date.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  if ([year, month, day, hours, minutes].some((n) => Number.isNaN(n))) {
    return null;
  }
  return tz === 'local'
    ? new Date(year, month - 1, day, hours, minutes, 0)
    : new Date(Date.UTC(year, month - 1, day, hours, minutes, 0));
}

const SectionTitle: React.FC<{ title: string; description?: string }> = ({
  title,
  description,
}) => (
  <div className="mb-4">
    <h3 className="text-sm font-bold text-ink">{title}</h3>
    {description && <p className="mt-0.5 text-xs text-ink-muted">{description}</p>}
  </div>
);

export const PushComposer: React.FC<PushComposerProps> = ({ appId }) => {
  const { selectedApp } = useAppSelector((state) => state.apps);
  const appName = selectedApp?.name || 'Vibe Message';
  const isViewer = selectedApp?.currentUserRole === 'viewer';

  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [iconMode, setIconMode] = useState<PushIconMode>('none');
  const [icon, setIcon] = useState('');
  const [image, setImage] = useState('');
  const [clickAction, setClickAction] = useState('');
  const [customData, setCustomData] = useState('');
  const [silent, setSilent] = useState(false);
  const [targetType, setTargetType] = useState<TargetType>('all');
  const [userIds, setUserIds] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('immediate');
  const [scheduledDate, setScheduledDate] = useState(today);
  const [scheduledTime, setScheduledTime] = useState('09:00');
  const [timezoneMode, setTimezoneMode] = useState<TimezoneMode>('local');
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [receipt, setReceipt] = useState<PushReceipt | null>(null);
  const [devices, setDevices] = useState<DeviceRow[] | null>(null);

  const disabled = isViewer || loading;

  const loadDevices = useCallback(async () => {
    try {
      const res = await ApiRequest(`/apps/${appId}/subscribers`, 'get');
      setDevices(Array.isArray(res?.data) ? res.data : []);
    } catch (error) {
      // Reach is a hint only; the composer works without it.
      if (!isCancelled(error)) {
        setDevices(null);
      }
    }
  }, [appId]);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  const ids = useMemo(() => parseUserIds(userIds), [userIds]);
  const reach = useMemo(() => {
    if (!devices) {
      return null;
    }
    const active = devices.filter((d) => d.is_active);
    if (targetType === 'all') {
      return active.length;
    }
    const wanted = new Set(ids);
    return active.filter((d) => wanted.has(d.external_user_id)).length;
  }, [devices, targetType, ids]);

  const scheduleDate = useMemo(
    () => resolveSchedule(scheduledDate, scheduledTime, timezoneMode),
    [scheduledDate, scheduledTime, timezoneMode]
  );

  const clearError = (key: FieldKey) =>
    setErrors((prev) => {
      if (!prev[key]) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });

  /** Any edit dismisses the receipt so the preview tracks the new draft. */
  const edit =
    <T,>(setter: (v: T) => void, key?: FieldKey) =>
    (v: T) => {
      setter(v);
      if (key) {
        clearError(key);
      }
      if (receipt) {
        setReceipt(null);
      }
    };

  const resetForm = () => {
    setTitle('');
    setBody('');
    setIconMode('none');
    setIcon('');
    setImage('');
    setClickAction('');
    setCustomData('');
    setSilent(false);
    setUserIds('');
    setDeliveryMode('immediate');
    setScheduledDate(today());
    setScheduledTime('09:00');
    setTimezoneMode('local');
    setErrors({});
  };

  const validate = (): {
    body: PushRequestBody | null;
    errors: Partial<Record<FieldKey, string>>;
  } => {
    const next: Partial<Record<FieldKey, string>> = {};

    if (!title.trim()) {
      next.title = 'Title is required';
    }

    const iconValue = iconMode === 'none' ? '' : icon.trim();
    if (iconMode === 'url' && iconValue && !isHttpUrl(iconValue)) {
      next.icon = 'Enter a full http(s) URL, e.g. https://example.com/icon.png';
    }
    if (image.trim() && !isHttpUrl(image.trim())) {
      next.image = 'Enter a full http(s) URL, e.g. https://example.com/banner.jpg';
    }
    const click = clickAction.trim();
    if (click && !isHttpUrl(click) && !click.startsWith('/')) {
      next.clickAction = 'Enter a full URL (https://…) or a path that starts with /';
    }

    let parsedData: unknown = undefined;
    const trimmedData = customData.trim();
    if (trimmedData) {
      if (trimmedData.startsWith('{') || trimmedData.startsWith('[')) {
        try {
          parsedData = JSON.parse(trimmedData);
        } catch {
          next.customData = 'Invalid JSON syntax in custom data. Fix it or send plain text.';
        }
      } else {
        parsedData = trimmedData;
      }
    }

    if (targetType === 'specific' && ids.length === 0) {
      next.userIds = 'Please enter at least one user ID';
    }

    let scheduledAt: string | undefined;
    if (deliveryMode === 'scheduled') {
      if (!scheduledDate) {
        next.schedule = 'Scheduled date is required';
      } else if (!scheduledTime) {
        next.schedule = 'Scheduled time is required';
      } else if (!scheduleDate) {
        next.schedule = 'Enter a valid date and time';
      } else if (scheduleDate.getTime() < Date.now()) {
        next.schedule = 'Scheduled date and time must be in the future';
      } else {
        scheduledAt = scheduleDate.toISOString();
      }
    }

    if (Object.keys(next).length > 0) {
      return { body: null, errors: next };
    }

    const request: PushRequestBody = {
      notification: {
        title: title.trim(),
        body: body.trim() || undefined,
        icon: iconValue || undefined,
        image: image.trim() || undefined,
        click_action: click || undefined,
        data: parsedData,
        silent: silent || undefined,
      },
    };
    if (targetType === 'specific') {
      request.targets = { externalUserIds: ids };
    }
    if (scheduledAt) {
      request.scheduledAt = scheduledAt;
    }
    return { body: request, errors: {} };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewer || loading) {
      return;
    }
    const result = validate();
    setErrors(result.errors);
    if (!result.body) {
      const first = Object.values(result.errors)[0];
      toast.error(first || 'Check the highlighted fields');
      return;
    }

    const snapshot = {
      title: title.trim(),
      body: body.trim(),
      icon: iconMode === 'none' ? '' : icon.trim(),
      image: image.trim(),
      silent,
      data: customData,
    };
    const scheduledFor = result.body.scheduledAt ? new Date(result.body.scheduledAt) : null;
    const audience = targetType === 'all' ? null : ids;

    try {
      setLoading(true);
      await ApiRequest(`/apps/${appId}/push`, 'post', result.body);

      if (scheduledFor) {
        toast.success(`Notification scheduled for ${formatPushDateTime(scheduledFor)}`);
        setReceipt({
          id: Date.now(),
          kind: 'scheduled',
          headline: `Scheduled for ${formatPushDateTime(scheduledFor)}`,
          detail: `Sends ${relativeTime(scheduledFor)}. Find it in the Scheduled tab.`,
          snapshot,
        });
      } else {
        toast.success('Notification sent');
        const n = reach;
        setReceipt({
          id: Date.now(),
          kind: 'sent',
          headline:
            n === null
              ? audience
                ? `Sent to ${audience.length} user${audience.length === 1 ? '' : 's'}`
                : 'Sent to all devices'
              : `Sent to ${n} device${n === 1 ? '' : 's'}`,
          detail:
            n === 0
              ? 'No active device matched. Register one with the SDK, then send again.'
              : 'Delivery status shows up in History.',
          snapshot,
        });
      }
      resetForm();
    } catch (error) {
      toast.error(pushErrorMessage(error, 'Failed to send push notification'));
    } finally {
      setLoading(false);
    }
  };

  const scheduleSummary =
    deliveryMode === 'scheduled' && scheduleDate
      ? `Sends ${scheduleDate.toLocaleString(undefined, {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })} your time (${scheduleDate.toLocaleString(undefined, {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'UTC',
        })} UTC), ${relativeTime(scheduleDate)}.`
      : null;

  const reachText =
    reach === null
      ? targetType === 'all'
        ? 'Every active device registered for this app.'
        : `${ids.length} user id${ids.length === 1 ? '' : 's'}.`
      : targetType === 'all'
        ? `Reaches ${reach} active device${reach === 1 ? '' : 's'}.`
        : `${ids.length} user id${ids.length === 1 ? '' : 's'}, ${reach} active device${reach === 1 ? '' : 's'}.`;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,24rem)] lg:items-start">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-panel border border-line bg-surface"
        aria-label="Compose notification"
      >
        <PanelHeader
          title="Compose notification"
          description="Send now or schedule it. Payloads are encrypted before they are stored."
        />

        {isViewer && (
          <div className="px-5 pt-5">
            <Callout tone="signal" title="Read-only access">
              Viewers can't send notifications. Ask the app owner for the moderator role.
            </Callout>
          </div>
        )}

        <fieldset disabled={disabled} className="divide-y divide-line">
          <section className="space-y-4 px-5 py-5">
            <SectionTitle title="Message" />
            <Field label="Title" error={errors.title} aside={`${title.length} characters`}>
              {(p) => (
                <Input
                  {...p}
                  value={title}
                  onChange={(e) => edit(setTitle, 'title')(e.target.value)}
                  placeholder="New message received"
                  required
                />
              )}
            </Field>
            <Field label="Body" aside="Optional">
              {(p) => (
                <Textarea
                  {...p}
                  rows={3}
                  value={body}
                  onChange={(e) => edit(setBody)(e.target.value)}
                  placeholder="Priya sent you a photo."
                />
              )}
            </Field>
            <Switch
              checked={silent}
              onChange={edit(setSilent)}
              disabled={disabled}
              label="Data-only (silent)"
              description="Nothing is shown to the user. Your service worker gets the payload and custom data."
            />
          </section>

          {!silent && (
            <section className="space-y-4 px-5 py-5">
              <SectionTitle title="Appearance" />
              <PushIconPicker
                mode={iconMode}
                value={icon}
                onModeChange={edit(setIconMode, 'icon')}
                onChange={edit(setIcon, 'icon')}
                disabled={disabled}
                error={errors.icon}
              />
              <Field
                label="Image"
                aside="Optional"
                error={errors.image}
                hint="A large picture under the text. Chrome on Windows and Android show it."
              >
                {(p) => (
                  <Input
                    {...p}
                    type="url"
                    inputMode="url"
                    value={image}
                    onChange={(e) => edit(setImage, 'image')(e.target.value)}
                    placeholder="https://example.com/banner.jpg"
                  />
                )}
              </Field>
              <Field
                label="Click action URL"
                aside="Optional"
                error={errors.clickAction}
                hint="Opens when the user clicks the notification."
              >
                {(p) => (
                  <Input
                    {...p}
                    type="url"
                    inputMode="url"
                    value={clickAction}
                    onChange={(e) => edit(setClickAction, 'clickAction')(e.target.value)}
                    placeholder="https://example.com/open"
                  />
                )}
              </Field>
            </section>
          )}

          <section className="space-y-4 px-5 py-5">
            <Field
              label="Custom data"
              aside="Optional"
              error={errors.customData}
              hint="Sent with the notification. A JSON object or array, or a plain string."
            >
              {(p) => (
                <Textarea
                  {...p}
                  rows={4}
                  value={customData}
                  onChange={(e) => edit(setCustomData, 'customData')(e.target.value)}
                  placeholder='{"orderId": "A-1042"} or a simple text string'
                  spellCheck={false}
                  className="font-mono text-xs"
                />
              )}
            </Field>
          </section>

          <section className="space-y-4 px-5 py-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <SectionTitle title="Audience" description={reachText} />
              <Segmented
                label="Audience"
                value={targetType}
                onChange={(v) => !disabled && edit(setTargetType, 'userIds')(v)}
                options={[
                  { value: 'all', label: 'All devices' },
                  { value: 'specific', label: 'Specific users' },
                ]}
              />
            </div>
            {targetType === 'specific' && (
              <Field
                label="External user ids"
                error={errors.userIds}
                hint="Comma or line separated. These are the ids you pass to registerDevice in the client SDK."
              >
                {(p) => (
                  <Textarea
                    {...p}
                    rows={2}
                    value={userIds}
                    onChange={(e) => edit(setUserIds, 'userIds')(e.target.value)}
                    placeholder="user-123, user-456"
                    spellCheck={false}
                    className="font-mono text-xs"
                  />
                )}
              </Field>
            )}
          </section>

          <section className="space-y-4 px-5 py-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <SectionTitle
                title="Delivery"
                description={
                  deliveryMode === 'immediate'
                    ? 'Queued for delivery as soon as you send.'
                    : 'Stored and sent at an absolute time.'
                }
              />
              <Segmented
                label="Delivery time"
                value={deliveryMode}
                onChange={(v) => !disabled && edit(setDeliveryMode, 'schedule')(v)}
                options={[
                  { value: 'immediate', label: 'Send now' },
                  { value: 'scheduled', label: 'Schedule' },
                ]}
              />
            </div>

            {deliveryMode === 'scheduled' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-sm font-semibold text-ink">Time zone</span>
                  <Segmented
                    label="Time zone"
                    size="sm"
                    value={timezoneMode}
                    onChange={(v) => !disabled && edit(setTimezoneMode, 'schedule')(v)}
                    options={[
                      { value: 'local', label: `Local (${localZone})` },
                      { value: 'utc', label: 'UTC' },
                    ]}
                  />
                </div>
                <div className="grid max-w-md grid-cols-2 gap-3">
                  <Field label="Date">
                    {(p) => (
                      <Input
                        {...p}
                        type="date"
                        min={today()}
                        value={scheduledDate}
                        onChange={(e) => edit(setScheduledDate, 'schedule')(e.target.value)}
                        aria-invalid={errors.schedule ? true : undefined}
                        required
                      />
                    )}
                  </Field>
                  <Field label={timezoneMode === 'utc' ? 'Time (UTC)' : 'Time'}>
                    {(p) => (
                      <Input
                        {...p}
                        type="time"
                        value={scheduledTime}
                        onChange={(e) => edit(setScheduledTime, 'schedule')(e.target.value)}
                        aria-invalid={errors.schedule ? true : undefined}
                        required
                      />
                    )}
                  </Field>
                </div>
                {errors.schedule ? (
                  <p className="text-xs font-medium text-bad" role="alert">
                    {errors.schedule}
                  </p>
                ) : (
                  scheduleSummary && <p className="text-xs text-ink-muted">{scheduleSummary}</p>
                )}
              </div>
            )}
          </section>
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas/60 px-5 py-4">
          <p className="text-xs text-ink-muted">
            {silent ? 'Data-only push' : 'Visible notification'} to{' '}
            {targetType === 'all'
              ? 'all devices'
              : `${ids.length} user id${ids.length === 1 ? '' : 's'}`}
            {deliveryMode === 'scheduled' ? ', scheduled' : ', sent now'}
          </p>
          <Button
            type="submit"
            size="lg"
            loading={loading}
            disabled={isViewer}
            icon={
              deliveryMode === 'scheduled' ? (
                <RiTimeLine size={18} />
              ) : (
                <RiSendPlaneLine size={18} />
              )
            }
            className="w-full sm:w-auto"
          >
            {loading
              ? deliveryMode === 'scheduled'
                ? 'Scheduling…'
                : 'Sending…'
              : deliveryMode === 'scheduled'
                ? 'Schedule notification'
                : 'Send notification'}
          </Button>
        </div>
      </form>

      <aside className="lg:sticky lg:top-6" aria-label="Notification preview">
        <PushPreview
          appName={appName}
          content={{
            title,
            body,
            icon: iconMode === 'none' ? '' : icon,
            image,
            silent,
            data: customData,
          }}
          receipt={receipt}
          onReceiptDone={() => setReceipt(null)}
        />
      </aside>
    </div>
  );
};
