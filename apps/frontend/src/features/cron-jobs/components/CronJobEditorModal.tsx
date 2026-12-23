import React, { useEffect, useMemo, useState } from 'react';
import { RiAddLine, RiDeleteBinLine } from '@remixicon/react';
import toast from 'react-hot-toast';
import {
  Button,
  Callout,
  Field,
  IconButton,
  Input,
  Modal,
  Segmented,
  Select,
  Switch,
  Textarea,
} from '@/components/ui';
import { cn } from '@/utils/cn';
import {
  getApiErrorCode,
  getApiErrorMessage,
  getApiFieldErrors,
  isCancelledError,
  useCreateCronJobMutation,
  useUpdateCronJobMutation,
  type CronJob,
  type HttpMethod,
} from '@/store/api';
import {
  CRON_CATEGORIES,
  CRON_PRESETS,
  describeCron,
  isValidCron,
  type CronCategory,
} from '@/features/cron-jobs/utils/cronHelper';
import { CRON_ERROR_CODES } from '@/features/cron-jobs/utils/cronErrors';
import { timezoneOptions } from '@/features/cron-jobs/utils/timezones';

type CategoryId = CronCategory['id'];

const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'];
const BODY_METHODS: HttpMethod[] = ['POST', 'PUT', 'PATCH'];
const RETRY_OPTIONS = ['0', '1', '2', '3'] as const;
const DEFAULT_SCHEDULE = '*/5 * * * *';

interface HeaderRow {
  key: string;
  value: string;
}

type FieldErrors = Partial<Record<'title' | 'url' | 'schedule', string>>;

export interface CronJobEditorModalProps {
  open: boolean;
  onClose: () => void;
  /** Called with the saved job; `created` is true for a new job. */
  onSaved: (job: CronJob, created: boolean) => void;
  /** Called when the server says the cron-job limit is reached. */
  onLimitReached?: () => void;
  editingJob?: CronJob | null;
}

/** Guess which preset tab fits an expression that is not one of the presets. */
function categoryFor(schedule: string): CategoryId {
  const preset = CRON_PRESETS.find((p) => p.value === schedule.trim());
  if (preset) {
    return preset.category;
  }
  const parts = schedule.trim().split(/\s+/);
  if (parts.length < 5) {
    return 'frequent';
  }
  if (parts[2] !== '*' || parts[3] !== '*') {
    return 'monthly';
  }
  if (parts[4] !== '*') {
    return 'weekly';
  }
  if (parts[1] !== '*' && !parts[1].startsWith('*/')) {
    return 'daily';
  }
  if (parts[1].startsWith('*/') || (parts[0] !== '*' && !parts[0].startsWith('*/'))) {
    return 'hourly';
  }
  return 'frequent';
}

const Section: React.FC<{ title: string; description?: string; children: React.ReactNode }> = ({
  title,
  description,
  children,
}) => (
  <fieldset className="space-y-4 border-t border-line pt-5 first:border-t-0 first:pt-0">
    <legend className="contents">
      <span className="block text-base font-bold text-ink">{title}</span>
      {description && <span className="mt-0.5 block text-sm text-ink-muted">{description}</span>}
    </legend>
    {children}
  </fieldset>
);

export const CronJobEditorModal: React.FC<CronJobEditorModalProps> = ({
  open,
  onClose,
  onSaved,
  onLimitReached,
  editingJob,
}) => {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [method, setMethod] = useState<HttpMethod>('GET');
  const [headers, setHeaders] = useState<HeaderRow[]>([]);
  const [body, setBody] = useState('');
  const [schedule, setSchedule] = useState(DEFAULT_SCHEDULE);
  const [category, setCategory] = useState<CategoryId>('frequent');
  const [timezone, setTimezone] = useState('UTC');
  const [timeoutSeconds, setTimeoutSeconds] = useState(30);
  const [retries, setRetries] = useState(0);
  const [notifyOnFailure, setNotifyOnFailure] = useState(true);
  const [enabled, setEnabled] = useState(true);
  const [createCronJob, { isLoading: creating }] = useCreateCronJobMutation();
  const [updateCronJob, { isLoading: updating }] = useUpdateCronJobMutation();
  const saving = creating || updating;
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  // Reset the form every time the modal opens.
  useEffect(() => {
    if (!open) {
      return;
    }
    if (editingJob) {
      setTitle(editingJob.title);
      setUrl(editingJob.url);
      setMethod(editingJob.method);
      setHeaders(
        editingJob.headers
          ? Object.entries(editingJob.headers).map(([key, value]) => ({ key, value }))
          : []
      );
      setBody(editingJob.body || '');
      setSchedule(editingJob.schedule);
      setCategory(categoryFor(editingJob.schedule));
      setTimezone(editingJob.timezone || 'UTC');
      setTimeoutSeconds(editingJob.timeout_seconds || 30);
      setRetries(editingJob.retries || 0);
      setNotifyOnFailure(editingJob.notify_on_failure !== false);
      setEnabled(editingJob.is_enabled);
    } else {
      setTitle('');
      setUrl('');
      setMethod('GET');
      setHeaders([]);
      setBody('');
      setSchedule(DEFAULT_SCHEDULE);
      setCategory('frequent');
      setTimezone('UTC');
      setTimeoutSeconds(30);
      setRetries(0);
      setNotifyOnFailure(true);
      setEnabled(true);
    }
    setFormError(null);
    setFieldErrors({});
  }, [open, editingJob]);

  const zones = useMemo(() => timezoneOptions(editingJob?.timezone), [editingJob]);
  const scheduleValid = isValidCron(schedule);
  const hasBody = BODY_METHODS.includes(method);
  const presets = CRON_PRESETS.filter((p) => p.category === category);

  const updateHeader = (index: number, field: keyof HeaderRow, value: string) =>
    setHeaders((rows) => rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));

  const formatBody = () => {
    if (!body.trim()) {
      return;
    }
    try {
      setBody(JSON.stringify(JSON.parse(body), null, 2));
      toast.success('JSON formatted');
    } catch {
      toast.error('The body is not valid JSON');
    }
  };

  const validate = (): FieldErrors => {
    const errors: FieldErrors = {};
    if (!title.trim()) {
      errors.title = 'Give the job a name.';
    }
    const trimmedUrl = url.trim();
    if (!trimmedUrl.startsWith('http://') && !trimmedUrl.startsWith('https://')) {
      errors.url = 'Enter a URL that starts with http:// or https://.';
    }
    if (!isValidCron(schedule)) {
      errors.schedule = 'Use 5 fields: minute hour day-of-month month day-of-week.';
    }
    return errors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    const headerMap: Record<string, string> = {};
    for (const h of headers) {
      if (h.key.trim()) {
        headerMap[h.key.trim()] = h.value;
      }
    }
    const trimmedBody = hasBody ? body.trim() : '';
    const base = {
      title: title.trim(),
      url: url.trim(),
      method,
      schedule: schedule.trim(),
      timezone,
      timeout_seconds: timeoutSeconds,
      retries,
      notify_on_failure: notifyOnFailure,
      is_enabled: enabled,
    };

    try {
      if (editingJob) {
        // Send empty values on edit so removed headers and bodies are cleared.
        const saved = await updateCronJob({
          id: editingJob.id,
          data: { ...base, headers: headerMap, body: trimmedBody },
        }).unwrap();
        toast.success('Cron job saved');
        onSaved(saved, false);
      } else {
        const saved = await createCronJob({
          ...base,
          headers: Object.keys(headerMap).length > 0 ? headerMap : undefined,
          body: trimmedBody || undefined,
        }).unwrap();
        toast.success('Cron job created');
        onSaved(saved, true);
      }
      onClose();
    } catch (err) {
      if (isCancelledError(err)) {
        return;
      }
      const message = getApiErrorMessage(err, 'Could not save the cron job. Try again.');
      const fields = getApiFieldErrors(err);
      switch (getApiErrorCode(err)) {
        case CRON_ERROR_CODES.INVALID_URL:
          setFieldErrors({ url: message });
          break;
        case CRON_ERROR_CODES.INVALID_SCHEDULE:
          setFieldErrors({ schedule: message });
          break;
        case CRON_ERROR_CODES.TITLE_REQUIRED:
          setFieldErrors({ title: message });
          break;
        case CRON_ERROR_CODES.LIMIT_REACHED:
          onLimitReached?.();
          setFormError(message);
          break;
        default:
          if (fields.title || fields.url || fields.schedule) {
            setFieldErrors({ title: fields.title, url: fields.url, schedule: fields.schedule });
          } else {
            setFormError(message);
          }
      }
    }
  };

  const formId = 'cron-job-editor';

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!saving}
      size="lg"
      title={editingJob ? 'Edit cron job' : 'Create cron job'}
      description="Vibe Message calls your URL on the schedule you set and logs every run."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={saving}>
            {editingJob ? 'Save cron job' : 'Create cron job'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-6">
        {formError && <Callout tone="bad">{formError}</Callout>}

        <Field label="Name" error={fieldErrors.title}>
          {(p) => (
            <Input
              {...p}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Production health check"
              maxLength={200}
            />
          )}
        </Field>

        <Section title="Request">
          <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
            <Field label="Method">
              {(p) => (
                <Select
                  {...p}
                  value={method}
                  onChange={(e) => setMethod(e.target.value as HttpMethod)}
                  className="font-mono"
                >
                  {HTTP_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="URL" error={fieldErrors.url}>
              {(p) => (
                <Input
                  {...p}
                  type="url"
                  inputMode="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://api.example.com/health"
                  className="font-mono"
                  spellCheck={false}
                />
              )}
            </Field>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-ink">Headers</span>
              <Button
                size="sm"
                variant="ghost"
                icon={<RiAddLine size={16} />}
                onClick={() => setHeaders((rows) => [...rows, { key: '', value: '' }])}
              >
                Add header
              </Button>
            </div>
            {headers.length === 0 ? (
              <p className="text-xs text-ink-muted">
                No custom headers. Requests send a Vibe Message user agent and Accept: */*.
              </p>
            ) : (
              <ul className="space-y-2">
                {headers.map((h, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <Input
                      aria-label={`Header ${i + 1} name`}
                      value={h.key}
                      onChange={(e) => updateHeader(i, 'key', e.target.value)}
                      placeholder="Authorization"
                      className="font-mono text-xs"
                      spellCheck={false}
                    />
                    <Input
                      aria-label={`Header ${i + 1} value`}
                      value={h.value}
                      onChange={(e) => updateHeader(i, 'value', e.target.value)}
                      placeholder="Bearer …"
                      className="font-mono text-xs"
                      spellCheck={false}
                    />
                    <IconButton
                      label="Remove header"
                      tone="danger"
                      onClick={() => setHeaders((rows) => rows.filter((_, j) => j !== i))}
                    >
                      <RiDeleteBinLine size={16} />
                    </IconButton>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {hasBody && (
            <Field
              label="Body"
              hint="Sent as application/json unless you set a Content-Type header."
              aside={
                <button
                  type="button"
                  onClick={formatBody}
                  className="font-semibold text-primary hover:underline"
                >
                  Format JSON
                </button>
              }
            >
              {(p) => (
                <Textarea
                  {...p}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder='{"ping": true}'
                  rows={4}
                  className="font-mono text-xs"
                  spellCheck={false}
                />
              )}
            </Field>
          )}
        </Section>

        <Section title="Schedule" description="Pick a preset or write your own cron expression.">
          <div className="scrollbar-thin -mx-1 overflow-x-auto px-1">
            <Segmented
              label="Preset group"
              size="sm"
              value={category}
              onChange={setCategory}
              options={CRON_CATEGORIES.map((c) => ({ value: c.id, label: c.name }))}
            />
          </div>
          <div className="flex flex-wrap gap-2" role="list" aria-label="Schedule presets">
            {presets.map((preset) => {
              const active = schedule.trim() === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  role="listitem"
                  aria-pressed={active}
                  title={preset.description}
                  onClick={() => {
                    setSchedule(preset.value);
                    setFieldErrors((f) => ({ ...f, schedule: undefined }));
                  }}
                  className={cn(
                    'rounded-control border px-3 py-1.5 text-xs font-semibold transition-colors',
                    active
                      ? 'border-primary bg-primary-soft text-primary'
                      : 'border-line-strong bg-surface text-ink-soft hover:border-ink-muted hover:text-ink'
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
            <Field
              label="Cron expression"
              error={fieldErrors.schedule}
              hint={
                <span className={cn(scheduleValid ? 'text-ink-soft' : 'text-ink-muted')}>
                  {scheduleValid
                    ? describeCron(schedule, timezone)
                    : 'minute (0–59), hour (0–23), day of month (1–31), month (1–12), day of week (0–7)'}
                </span>
              }
            >
              {(p) => (
                <Input
                  {...p}
                  value={schedule}
                  onChange={(e) => {
                    setSchedule(e.target.value);
                    setCategory(categoryFor(e.target.value));
                  }}
                  placeholder="*/5 * * * *"
                  className="font-mono"
                  spellCheck={false}
                  autoComplete="off"
                />
              )}
            </Field>
            <Field label="Time zone">
              {(p) => (
                <Select {...p} value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                  {zones.map((z) => (
                    <option key={z} value={z}>
                      {z.replace(/_/g, ' ')}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        </Section>

        <Section title="Behaviour">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label="Timeout"
              aside={<span className="tabular text-xs text-ink-soft">{timeoutSeconds} s</span>}
              hint="A run that takes longer is marked failed."
            >
              {(p) => (
                <input
                  {...p}
                  type="range"
                  min={5}
                  max={120}
                  step={5}
                  value={timeoutSeconds}
                  onChange={(e) => setTimeoutSeconds(parseInt(e.target.value, 10))}
                  className="h-10 w-full cursor-pointer accent-[rgb(var(--c-primary))]"
                />
              )}
            </Field>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-ink">Retries</span>
              <Segmented
                label="Retries"
                value={String(retries) as (typeof RETRY_OPTIONS)[number]}
                onChange={(v) => setRetries(parseInt(v, 10))}
                options={RETRY_OPTIONS.map((r) => ({ value: r, label: r }))}
                className="self-start"
              />
              <p className="text-xs text-ink-muted">
                Extra attempts before a run counts as failed.
              </p>
            </div>
          </div>
          <div className="space-y-4 rounded-panel border border-line px-4 py-4">
            <Switch
              checked={notifyOnFailure}
              onChange={setNotifyOnFailure}
              label="Alert me when a run fails"
              description="Sends a push notification to your browser if the request fails or times out."
            />
            <div className="h-px bg-line" />
            <Switch
              checked={enabled}
              onChange={setEnabled}
              label="Enabled"
              description="Paused jobs keep their settings and history but do not run on schedule."
            />
          </div>
        </Section>
      </form>
    </Modal>
  );
};
