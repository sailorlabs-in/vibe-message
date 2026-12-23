'use client';

import { permissionSnippet } from '@/app/_lib/snippets';
import type { BrowserSupport, PermissionState } from '@/app/_lib/types';
import { Badge } from './badge';
import { Button } from './button';
import { Callout, ErrorCallout } from './callout';
import { CodeBlock } from './code-block';
import { Step, type StepState } from './step';

export interface PermissionStepProps {
  permission: PermissionState;
  support: BrowserSupport | null;
  requesting: boolean;
  error?: string;
  onRequest: () => void;
}

function stateOf(permission: PermissionState): StepState {
  switch (permission) {
    case 'granted':
      return 'done';
    case 'denied':
    case 'unsupported':
      return 'blocked';
    case 'default':
      return 'active';
    default:
      return 'todo';
  }
}

function StatusPill({ permission }: { permission: PermissionState }) {
  switch (permission) {
    case 'granted':
      return (
        <Badge tone="ok" dot>
          Allowed
        </Badge>
      );
    case 'denied':
      return (
        <Badge tone="bad" dot>
          Blocked
        </Badge>
      );
    case 'unsupported':
      return (
        <Badge tone="bad" dot>
          Not supported
        </Badge>
      );
    case 'default':
      return (
        <Badge tone="signal" dot live>
          Not asked yet
        </Badge>
      );
    default:
      return <Badge>Checking</Badge>;
  }
}

/** Explains why push cannot work in this browser, most specific reason first. */
function UnsupportedHelp({ support }: { support: BrowserSupport | null }) {
  if (support && !support.secureContext) {
    return (
      <Callout tone="bad" title="Web push needs a secure page">
        <p>
          Open this demo over <code className="font-mono">https://</code> or on{' '}
          <code className="font-mono">localhost</code>. Browsers turn push off on plain http.
        </p>
      </Callout>
    );
  }
  return (
    <Callout tone="bad" title="This browser cannot receive web push here">
      <p>
        Use a current Chrome, Edge, Firefox or Safari. On iPhone and iPad, add this page to the Home
        Screen first (iOS 16.4 or later) and open it from there.
      </p>
    </Callout>
  );
}

export function PermissionStep({
  permission,
  support,
  requesting,
  error,
  onRequest,
}: PermissionStepProps) {
  const noPush =
    support !== null && (!support.secureContext || !support.serviceWorker || !support.pushManager);

  return (
    <Step
      number={2}
      id="permission"
      title="Allow notifications"
      state={noPush ? 'blocked' : stateOf(permission)}
      status={<StatusPill permission={noPush ? 'unsupported' : permission} />}
      description={
        <p>
          The browser asks once per site. Registering in step 3 asks too, so this step only shows
          the prompt on its own.
        </p>
      }
      code={<CodeBlock title="permission.ts" code={permissionSnippet()} />}
    >
      {noPush || permission === 'unsupported' ? (
        <UnsupportedHelp support={support} />
      ) : permission === 'denied' ? (
        <Callout tone="bad" title="Notifications are blocked for this site">
          <p>
            Open the site settings (the icon left of the address bar), set Notifications to Allow,
            then reload. The browser will not ask again by itself.
          </p>
        </Callout>
      ) : permission === 'granted' ? (
        <p className="text-sm text-ink-soft">This site may show notifications.</p>
      ) : (
        <Button
          variant="secondary"
          onClick={onRequest}
          loading={requesting}
          disabled={permission === 'checking'}
        >
          Allow notifications
        </Button>
      )}
      {error && permission !== 'denied' && <ErrorCallout message={error} step="permission" />}
    </Step>
  );
}
