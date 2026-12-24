import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { RiSendPlaneLine, RiTimeLine } from '@remixicon/react';
import {
  getApiErrorMessage,
  useGetAppQuery,
  useGetAppSubscribersQuery,
  useSendPushMutation,
  type SendPushRequest,
} from '@/store/api';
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
import { formatPushDateTime, isHttpUrl, parseUserIds, relativeTime } from './PushUtils';
import {
  ComposerDisclosure,
  PushButtonsSection,
  PushDeliveryOptionsSection,
  PushDisplaySection,
  type AdvancedChange,
} from './PushAdvanced';
import { PushAudienceFilters } from './PushAudienceFilters';
import {
  advancedCounts,
  buildAdvanced,
  emptyAdvanced,
  matchesAudience,
  type AdvancedDraft,
  type AdvancedErrors,
} from './PushAdvancedUtils';

interface PushComposerProps {
  appId: string;
}

type TargetType = 'all' | 'specific';
type DeliveryMode = 'immediate' | 'scheduled';
type TimezoneMode = 'local' | 'utc';
type FieldKey = 'title' | 'icon' | 'image' | 'clickAction' | 'customData' | 'userIds' | 'schedule';

type PushRequestBody = SendPushRequest;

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
  const { data: app } = useGetAppQuery(appId);
  const appName = app?.name || 'Vibe Message';
  const isViewer = app?.currentUserRole === 'viewer';

  // Reach is a hint only: if the device list fails, the composer still works.
  const { data: devices } = useGetAppSubscribersQuery(appId);
  const [sendPush, { isLoading: loading }] = useSendPushMutation();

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
  const [adv, setAdv] = useState<AdvancedDraft>(emptyAdvanced);
  const [advErrors, setAdvErrors] = useState<AdvancedErrors>({});

  const disabled = isViewer || loading;

  const ids = useMemo(() => parseUserIds(userIds), [userIds]);
  const filterProps = useMemo(
    () => adv.properties.filter((p) => p.name.trim() && p.value.trim()),
    [adv.properties]
  );
  const hasFilters = adv.topics.length > 0 || filterProps.length > 0;
  const reach = useMemo(() => {
    if (!devices) {
      return null;
    }
    // Gateways older than SDK 1.2 list no topics or properties: no estimate then.
    if (
      (adv.topics.length && devices.some((d) => !Array.isArray(d.topics))) ||
      (filterProps.length && devices.some((d) => !d.properties))
    ) {
      return null;
    }
    const wanted = targetType === 'all' ? null : new Set(ids);
    return devices.filter((d) => d.is_active && matchesAudience(d, wanted, adv.topics, filterProps))
      .length;
  }, [devices, targetType, ids, adv.topics, filterProps]);
  const counts = advancedCounts(adv);
  const sectionHasError = (prefixes: string[]) =>
    Object.keys(advErrors).some((k) => prefixes.some((p) => k.startsWith(p)));

  const changeAdv: AdvancedChange = (patch, clear) => {
    setAdv((prev) => ({ ...prev, ...patch }));
    if (clear?.length) {
      setAdvErrors((prev) => {
        if (!clear.some((k) => prev[k])) {
          return prev;
        }
        const next = { ...prev };
        clear.forEach((k) => delete next[k]);
        return next;
      });
    }
    if (receipt) {
      setReceipt(null);
    }
  };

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
    setAdv(emptyAdvanced());
    setAdvErrors({});
  };

  const validate = (): {
    body: PushRequestBody | null;
    errors: Partial<Record<FieldKey, string>>;
    advErrors: AdvancedErrors;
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

    const advanced = buildAdvanced(adv, silent);

    if (Object.keys(next).length > 0 || Object.keys(advanced.errors).length > 0) {
      return { body: null, errors: next, advErrors: advanced.errors };
    }

    const request: PushRequestBody = {
      notification: {
        title: title.trim(),
        body: body.trim() || undefined,
        icon: iconValue || undefined,
        image: image.trim() || undefined,
        click_action: click || undefined,
        data: parsedData as PushRequestBody['notification']['data'],
        silent: silent || undefined,
        ...advanced.notification,
      },
    };
    const targets: NonNullable<PushRequestBody['targets']> = { ...advanced.targets };
    if (targetType === 'specific') {
      targets.externalUserIds = ids;
    }
    if (Object.keys(targets).length > 0) {
      request.targets = targets;
    }
    if (advanced.options) {
      request.options = advanced.options;
    }
    if (scheduledAt) {
      request.scheduledAt = scheduledAt;
    }
    return { body: request, errors: {}, advErrors: {} };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewer || loading) {
      return;
    }
    const result = validate();
    setErrors(result.errors);
    setAdvErrors(result.advErrors);
    if (!result.body) {
      const first = Object.values(result.errors)[0] ?? Object.values(result.advErrors)[0];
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
      actions: silent ? undefined : result.body.notification.actions,
    };
    const scheduledFor = result.body.scheduledAt ? new Date(result.body.scheduledAt) : null;
    const audience = targetType === 'all' ? null : ids;
    const filtered = hasFilters;

    try {
      await sendPush({ appId, body: result.body }).unwrap();

      if (scheduledFor) {
        toast.success(`Notification scheduled for ${formatPushDateTime(scheduledFor)}`);
        setReceipt({
          id: Date.now(),
          kind: 'scheduled',
          headline: `Scheduled for ${formatPushDateTime(scheduledFor)}`,
          detail: `Sends ${relativeTime(scheduledFor)}. Find it in the Scheduled tab.`,
          count: null,
          snapshot,
        });
      } else {
        toast.success('Notification sent');
        const n = reach;
        setReceipt({
          id: Date.now(),
          kind: 'sent',
          // `{n}` counts up from 0 in the receipt.
          headline:
            n === null
              ? audience
                ? `Sent to {n} user${audience.length === 1 ? '' : 's'}`
                : filtered
                  ? 'Sent to matching devices'
                  : 'Sent to all devices'
              : `Sent to {n} device${n === 1 ? '' : 's'}`,
          count: n === null ? (audience ? audience.length : null) : n,
          detail:
            n === 0
              ? 'No active device matched. Register one with the SDK, then send again.'
              : 'Delivery status shows up in History.',
          snapshot,
        });
      }
      resetForm();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to send push notification'));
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

  const filterNote = hasFilters ? ' Narrowed by the audience filters below.' : '';
  const reachText =
    (reach === null
      ? targetType === 'all'
        ? hasFilters
          ? 'Active devices that match the filters.'
          : 'Every active device registered for this app.'
        : `${ids.length} user id${ids.length === 1 ? '' : 's'}.`
      : targetType === 'all'
        ? `Reaches ${reach} active device${reach === 1 ? '' : 's'}.`
        : `${ids.length} user id${ids.length === 1 ? '' : 's'}, ${reach} active device${reach === 1 ? '' : 's'}.`) +
    filterNote;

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

          <div>
            <div className="px-5 pt-5">
              <h3 className="text-sm font-bold text-ink">Advanced</h3>
              <p className="mt-0.5 text-xs text-ink-muted">
                Optional. Leave these closed to send exactly what you see in the preview.
              </p>
            </div>
            <div className="divide-y divide-line">
              {!silent && (
                <ComposerDisclosure
                  title="Buttons"
                  description="Up to two action buttons on the notification."
                  count={counts.buttons}
                  forceOpen={sectionHasError(['action'])}
                >
                  <PushButtonsSection
                    draft={adv}
                    onChange={changeAdv}
                    errors={advErrors}
                    disabled={disabled}
                  />
                </ComposerDisclosure>
              )}
              {!silent && (
                <ComposerDisclosure
                  title="Display"
                  description="Badge, replacing earlier notifications, staying on screen."
                  count={counts.display}
                  forceOpen={sectionHasError(['badge'])}
                >
                  <PushDisplaySection
                    draft={adv}
                    onChange={changeAdv}
                    errors={advErrors}
                    disabled={disabled}
                  />
                </ComposerDisclosure>
              )}
              <ComposerDisclosure
                title="Delivery options"
                description="Time to live, urgency and collapse key."
                count={counts.delivery}
                forceOpen={sectionHasError(['ttl', 'collapseKey'])}
              >
                <PushDeliveryOptionsSection
                  draft={adv}
                  onChange={changeAdv}
                  errors={advErrors}
                  disabled={disabled}
                />
              </ComposerDisclosure>
              <ComposerDisclosure
                title="Audience filters"
                description="Only devices with these topics or properties."
                count={counts.audience}
                forceOpen={sectionHasError(['topics', 'prop'])}
              >
                <PushAudienceFilters
                  appId={appId}
                  draft={adv}
                  onChange={changeAdv}
                  errors={advErrors}
                  disabled={disabled}
                />
              </ComposerDisclosure>
            </div>
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas/60 px-5 py-4">
          <p className="text-xs text-ink-muted">
            {silent ? 'Data-only push' : 'Visible notification'} to{' '}
            {targetType === 'all'
              ? hasFilters
                ? 'matching devices'
                : 'all devices'
              : `${ids.length} user id${ids.length === 1 ? '' : 's'}`}
            {targetType === 'specific' && hasFilters ? ' (filtered)' : ''}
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
            actions: adv.actions
              .filter((a) => a.title.trim())
              .map((a) => ({ action: a.id, title: a.title })),
          }}
          receipt={receipt}
          onReceiptDone={() => setReceipt(null)}
        />
      </aside>
    </div>
  );
};
