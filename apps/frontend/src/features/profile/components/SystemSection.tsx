import React, { useCallback, useEffect, useId, useState } from 'react';
import toast from 'react-hot-toast';
import { systemService, type SystemSettings } from '@/utils/systemService';
import {
  Button,
  Callout,
  Checkbox,
  Field,
  Input,
  Panel,
  PanelBody,
  PanelHeader,
  Skeleton,
} from '@/components/ui';
import { DeviceWipePanel } from '@/components/system/DeviceWipePanel';
import { apiErrorMessage } from '@/features/profile/utils/apiError';
import { PasswordInput } from './PasswordInput';
import { SectionFooter } from './SectionFooter';

interface FormState {
  retention: string;
  smtpHost: string;
  smtpPort: string;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
  hideForgotPassword: boolean;
  hideEmailVerification: boolean;
}

const toForm = (s: SystemSettings): FormState => ({
  retention: String(s.default_retention_days ?? 14),
  smtpHost: s.smtp_host ?? '',
  smtpPort: String(s.smtp_port || 587),
  smtpSecure: !!s.smtp_secure,
  smtpUser: s.smtp_user ?? '',
  smtpPass: s.smtp_pass ?? '',
  smtpFrom: s.smtp_from ?? '',
  hideForgotPassword: !!s.hide_forgot_password,
  hideEmailVerification: !!s.hide_email_verification,
});

const isPositiveInt = (v: string) => /^\d+$/.test(v.trim()) && parseInt(v, 10) >= 1;

const Group: React.FC<{ title: string; description?: string; children: React.ReactNode }> = ({
  title,
  description,
  children,
}) => {
  const id = useId();
  return (
    <div
      role="group"
      aria-labelledby={id}
      className="grid gap-x-8 gap-y-4 border-t border-line px-5 py-6 first:border-t-0 lg:grid-cols-[14rem_1fr]"
    >
      <div>
        <h3 id={id} className="text-sm font-bold text-ink">
          {title}
        </h3>
        {description && <p className="mt-1 text-xs text-ink-muted">{description}</p>}
      </div>
      <div className="min-w-0 space-y-4">{children}</div>
    </div>
  );
};

/** Super admin: installation-wide settings (system_settings row 1). */
export const SystemSection: React.FC = () => {
  const [initial, setInitial] = useState<FormState | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [envSmtp, setEnvSmtp] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoadError(null);
    systemService
      .getSettings()
      .then((s) => {
        const f = toForm(s);
        setInitial(f);
        setForm(f);
        setEnvSmtp(!!s.smtp_env_configured);
      })
      .catch((err: unknown) =>
        setLoadError(apiErrorMessage(err, 'Could not load the system settings.'))
      );
  }, []);

  useEffect(load, [load]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => (f ? { ...f, [key]: value } : f));

  if (loadError) {
    return (
      <Panel>
        <PanelHeader title="System settings" />
        <PanelBody>
          <Callout
            tone="bad"
            title="Settings did not load"
            action={
              <Button size="sm" variant="secondary" onClick={load}>
                Try again
              </Button>
            }
          >
            {loadError}
          </Callout>
        </PanelBody>
      </Panel>
    );
  }

  if (!form || !initial) {
    return (
      <Panel aria-busy="true">
        <PanelHeader title="System settings" description="Loading the current values." />
        <PanelBody className="space-y-4">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-2/3" />
        </PanelBody>
      </Panel>
    );
  }

  const dirty = (Object.keys(form) as Array<keyof FormState>).some((k) => form[k] !== initial[k]);
  const retentionError = isPositiveInt(form.retention)
    ? undefined
    : 'Enter a whole number of days, 1 or more.';
  const portError =
    envSmtp || form.smtpPort.trim() === '' || /^\d+$/.test(form.smtpPort.trim())
      ? undefined
      : 'Enter a port number, for example 587.';

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty || retentionError || portError) {
      return;
    }
    setSaving(true);
    try {
      await systemService.updateSettings({
        default_retention_days: parseInt(form.retention, 10),
        smtp_host: form.smtpHost.trim(),
        smtp_port: parseInt(form.smtpPort, 10) || 587,
        smtp_secure: form.smtpSecure,
        smtp_user: form.smtpUser.trim(),
        smtp_pass: form.smtpPass,
        smtp_from: form.smtpFrom.trim(),
        hide_forgot_password: form.hideForgotPassword,
        hide_email_verification: form.hideEmailVerification,
      });
      const saved = { ...form, smtpPort: String(parseInt(form.smtpPort, 10) || 587) };
      setForm(saved);
      setInitial(saved);
      toast.success('System settings saved');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not save the system settings. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Panel>
        <PanelHeader
          title="System settings"
          description="Apply to every user on this installation."
        />
        <form onSubmit={onSubmit} noValidate>
          <Group
            title="Retention"
            description="Apps without their own retention use this. Cleanup runs every night at 00:00."
          >
            <Field
              label="Keep notification history for"
              error={retentionError}
              hint={
                retentionError
                  ? undefined
                  : 'Older notifications and their delivery logs are deleted.'
              }
              className="max-w-xs"
            >
              {(p) => (
                <div className="flex items-center gap-2">
                  <Input
                    {...p}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={form.retention}
                    onChange={(e) => set('retention', e.target.value)}
                    className="tabular w-28"
                  />
                  <span className="text-sm text-ink-soft">days</span>
                </div>
              )}
            </Field>
          </Group>

          <Group
            title="Email (SMTP)"
            description="Used for verification, password reset and account emails."
          >
            {envSmtp && (
              <Callout tone="info" title="Set by environment variables">
                SMTP_HOST is set on the server, so these fields are read only and the environment
                values are used.
              </Callout>
            )}
            <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
              <Field label="Host">
                {(p) => (
                  <Input
                    {...p}
                    value={form.smtpHost}
                    onChange={(e) => set('smtpHost', e.target.value)}
                    disabled={envSmtp}
                    placeholder="smtp.example.com"
                    spellCheck={false}
                  />
                )}
              </Field>
              <Field label="Port" error={portError}>
                {(p) => (
                  <Input
                    {...p}
                    type="number"
                    inputMode="numeric"
                    value={form.smtpPort}
                    onChange={(e) => set('smtpPort', e.target.value)}
                    disabled={envSmtp}
                    placeholder="587"
                    className="tabular"
                  />
                )}
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Username">
                {(p) => (
                  <Input
                    {...p}
                    value={form.smtpUser}
                    onChange={(e) => set('smtpUser', e.target.value)}
                    disabled={envSmtp}
                    autoComplete="off"
                    spellCheck={false}
                  />
                )}
              </Field>
              <Field label="Password">
                {(p) => (
                  <PasswordInput
                    {...p}
                    value={form.smtpPass}
                    onChange={(e) => set('smtpPass', e.target.value)}
                    disabled={envSmtp}
                    autoComplete="new-password"
                  />
                )}
              </Field>
            </div>
            <Field label="From address" hint="Shown as the sender of every email.">
              {(p) => (
                <Input
                  {...p}
                  value={form.smtpFrom}
                  onChange={(e) => set('smtpFrom', e.target.value)}
                  disabled={envSmtp}
                  placeholder="Vibe Message <alerts@example.com>"
                />
              )}
            </Field>
            <Checkbox
              label="Use SSL/TLS"
              description="Connect over TLS from the start (usually port 465). Leave off for STARTTLS on 587."
              checked={form.smtpSecure}
              onChange={(e) => set('smtpSecure', e.target.checked)}
              disabled={envSmtp}
            />
          </Group>

          <Group
            title="Sign-in screens"
            description="Both are hidden automatically while no SMTP server is configured."
          >
            <Checkbox
              label="Hide “Forgot password”"
              description="People cannot reset their own password from the sign-in screen."
              checked={form.hideForgotPassword}
              onChange={(e) => set('hideForgotPassword', e.target.checked)}
            />
            <Checkbox
              label="Skip email verification"
              description="New accounts can sign in without confirming their email address."
              checked={form.hideEmailVerification}
              onChange={(e) => set('hideEmailVerification', e.target.checked)}
            />
          </Group>

          <SectionFooter note={dirty ? 'You have unsaved changes.' : undefined}>
            {dirty && (
              <Button variant="ghost" onClick={() => setForm(initial)} disabled={saving}>
                Discard
              </Button>
            )}
            <Button
              type="submit"
              loading={saving}
              disabled={!dirty || !!retentionError || !!portError}
            >
              Save changes
            </Button>
          </SectionFooter>
        </form>
      </Panel>

      <DeviceWipePanel />
    </div>
  );
};
