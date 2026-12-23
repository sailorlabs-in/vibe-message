'use client';

import { clientInitSnippet } from '@/app/_lib/snippets';
import type { ConfigField, DemoConfig } from '@/app/_lib/types';
import { Badge } from './badge';
import { Button } from './button';
import { CodeBlock } from './code-block';
import { Field } from './field';
import { IconDice, IconSave } from './icons';
import { Step, type StepState } from './step';

export interface ConnectStepProps {
  config: DemoConfig;
  dirty: boolean;
  onFieldChange: (field: ConfigField, value: string) => void;
  onSave: () => void;
  onNewUserId: () => void;
}

export function ConnectStep({
  config,
  dirty,
  onFieldChange,
  onSave,
  onNewUserId,
}: ConnectStepProps) {
  const hasKeys = Boolean(config.appId && config.publicKey && config.secretKey);
  const state: StepState = hasKeys && !dirty ? 'done' : 'active';

  return (
    <Step
      number={1}
      id="connect"
      title="Connect your app"
      state={state}
      status={
        !hasKeys ? (
          <Badge>Needs keys</Badge>
        ) : dirty ? (
          <Badge tone="signal" dot>
            Unsaved changes
          </Badge>
        ) : (
          <Badge tone="ok" dot>
            Saved
          </Badge>
        )
      }
      description={
        <p>
          Paste the keys of an app from the{' '}
          <a
            href="https://vibemessage.sailorlabs.in"
            className="font-medium text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary"
          >
            Vibe Message dashboard
          </a>
          . They stay in this browser&apos;s localStorage.
        </p>
      }
      code={<CodeBlock title="client.ts" code={clientInitSnippet(config)} />}
    >
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
      >
        <Field
          className="sm:col-span-2"
          label="Gateway URL"
          value={config.baseUrl}
          onValueChange={(v) => onFieldChange('baseUrl', v)}
          placeholder="http://localhost:3200"
          inputMode="url"
          mono
          hint={
            <>
              <code className="font-mono">/api</code> is added when it is missing.
            </>
          }
        />
        <Field
          label="App ID"
          value={config.appId}
          onValueChange={(v) => onFieldChange('appId', v)}
          placeholder="app_…"
          mono
        />
        <Field
          label="Public key"
          value={config.publicKey}
          onValueChange={(v) => onFieldChange('publicKey', v)}
          placeholder="Used by the browser SDK"
          mono
        />
        <Field
          className="sm:col-span-2"
          label="Secret key"
          value={config.secretKey}
          onValueChange={(v) => onFieldChange('secretKey', v)}
          placeholder="sk_…"
          mono
          secret
          hint="Only the server SDK uses it. This demo sends from the browser so one page can do everything; in your app it stays on your backend."
        />
        <Field
          label="Your user id"
          value={config.userId}
          onValueChange={(v) => onFieldChange('userId', v)}
          placeholder="user-1"
          mono
          hint="This browser is registered under it."
          action={
            <button
              type="button"
              onClick={onNewUserId}
              aria-label="Generate a new user id"
              title="Generate a new user id"
              className="inline-flex h-8 w-8 items-center justify-center rounded-control text-ink-muted transition-colors hover:bg-raised hover:text-ink"
            >
              <IconDice />
            </button>
          }
        />
        <Field
          label="Other user id"
          value={config.otherUserId}
          onValueChange={(v) => onFieldChange('otherUserId', v)}
          placeholder="user-2"
          mono
          hint="Register it in a second browser to test sending between users."
        />
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" variant={dirty ? 'primary' : 'secondary'} icon={<IconSave />}>
            Save settings
          </Button>
        </div>
      </form>
    </Step>
  );
}
