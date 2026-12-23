'use client';

import { registerSnippet } from '@/app/_lib/snippets';
import type { DemoConfig, DeviceInfo } from '@/app/_lib/types';
import { Badge } from './badge';
import { Button } from './button';
import { Callout, ErrorCallout } from './callout';
import { CodeBlock } from './code-block';
import { CopyButton } from './copy-button';
import { IconRefresh, IconTrash, IconUnlink } from './icons';
import { Step, type StepState } from './step';

export interface RegisterStepProps {
  config: DemoConfig;
  isRegistered: boolean;
  device: DeviceInfo | null;
  earlierEndpoint: string | null;
  registering: boolean;
  clearing: boolean;
  unregistering: boolean;
  error?: string;
  onRegister: (again: boolean) => void;
  onClear: () => void;
  onUnregister: () => void;
}

function DeviceRow({ label, value }: { label: string; value?: string }) {
  if (!value) {
    return null;
  }
  return (
    <div className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-2 px-3 py-1.5">
      <dt className="text-2xs font-semibold text-ink-muted">{label}</dt>
      <dd className="truncate font-mono text-2xs text-ink" title={value}>
        {value}
      </dd>
      <CopyButton
        value={value}
        label={`Copy ${label.toLowerCase()}`}
        className="text-ink-muted hover:bg-raised hover:text-ink"
      />
    </div>
  );
}

export function RegisterStep({
  config,
  isRegistered,
  device,
  earlierEndpoint,
  registering,
  clearing,
  unregistering,
  error,
  onRegister,
  onClear,
  onUnregister,
}: RegisterStepProps) {
  const canRegister = Boolean(config.appId && config.userId);
  const state: StepState = isRegistered ? 'done' : error ? 'blocked' : 'active';

  return (
    <Step
      number={3}
      id="register"
      title="Register this browser"
      state={state}
      status={
        isRegistered ? (
          <Badge tone="ok" dot>
            Listening
          </Badge>
        ) : error ? (
          <Badge tone="bad" dot>
            Failed
          </Badge>
        ) : (
          <Badge>Not registered</Badge>
        )
      }
      description={
        <p>
          The SDK installs the service worker, subscribes through the browser&apos;s push service
          and sends the subscription to the gateway, encrypted with the public key. The device is
          stored under user id{' '}
          <code className="rounded bg-raised px-1.5 py-0.5 font-mono text-[0.85em] text-ink">
            {config.userId || '…'}
          </code>
          .
        </p>
      }
      code={<CodeBlock title="register.ts" code={registerSnippet(config)} />}
    >
      {isRegistered ? (
        <>
          {device && (
            <dl className="divide-y divide-line overflow-hidden rounded-panel border border-line bg-surface">
              <DeviceRow label="User id" value={device.userId} />
              <DeviceRow label="Endpoint" value={device.endpoint} />
              <DeviceRow label="p256dh" value={device.p256dh} />
              <DeviceRow label="auth" value={device.auth} />
            </dl>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<IconRefresh size={14} />}
              loading={registering}
              onClick={() => onRegister(true)}
            >
              Register again
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<IconTrash size={14} />}
              loading={clearing}
              onClick={onClear}
            >
              Remove subscription
            </Button>
            <Button
              variant="danger"
              size="sm"
              icon={<IconUnlink size={14} />}
              loading={unregistering}
              onClick={onUnregister}
            >
              Unregister device
            </Button>
          </div>
          <ul className="space-y-1 text-2xs text-ink-muted">
            <li>
              <span className="font-semibold text-ink-soft">Register again</span> makes a fresh
              subscription for the same user id.
            </li>
            <li>
              <span className="font-semibold text-ink-soft">Remove subscription</span> unsubscribes
              in this browser only. The gateway turns the device off when its next push fails.
            </li>
            <li>
              <span className="font-semibold text-ink-soft">Unregister device</span> calls{' '}
              <code className="font-mono">client.unregisterDevice()</code> so the gateway stops
              sending to this user here.
            </li>
          </ul>
        </>
      ) : (
        <>
          {earlierEndpoint && (
            <Callout title="This browser is still subscribed from an earlier visit">
              <p>Register again to listen for messages on this page.</p>
            </Callout>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={() => onRegister(Boolean(earlierEndpoint))}
              loading={registering}
              disabled={!canRegister}
            >
              {registering ? 'Registering' : 'Register this browser'}
            </Button>
            {!canRegister && (
              <p className="text-xs text-ink-muted">Add the App ID in step 1 first.</p>
            )}
            {earlierEndpoint && (
              <Button
                variant="ghost"
                size="sm"
                icon={<IconTrash size={14} />}
                loading={clearing}
                onClick={onClear}
              >
                Remove old subscription
              </Button>
            )}
          </div>
        </>
      )}
      {error && <ErrorCallout message={error} step="register" />}
    </Step>
  );
}
