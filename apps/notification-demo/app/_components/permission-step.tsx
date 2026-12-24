'use client';

import type { InstallState } from 'vibe-message';
import { permissionSnippet, softAskSnippet } from '@/app/_lib/snippets';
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
  /** SDK 1.2 */
  installState: InstallState | null;
  softAsking: boolean;
  /** App ID and public key are filled in (the soft ask needs a client). */
  canSoftAsk: boolean;
  onSoftAsk: () => void;
  onShowInstallGuide: () => void;
}

/** iPhone and iPad Safari only allow push for sites opened from the Home Screen. */
function InstallHint({ onShow, canShow }: { onShow: () => void; canShow: boolean }) {
  return (
    <Callout tone="signal" title="Add this page to your Home Screen first">
      <p>
        On iPhone and iPad, Safari only allows notifications for sites opened from the Home Screen
        (iOS 16.4 or later). Tap Share, then Add to Home Screen, and open the demo from there.
      </p>
      {canShow && (
        <Button variant="secondary" size="sm" onClick={onShow} className="mt-1">
          Show me how
        </Button>
      )}
    </Callout>
  );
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
  installState,
  softAsking,
  canSoftAsk,
  onSoftAsk,
  onShowInstallGuide,
}: PermissionStepProps) {
  const needsInstall = installState?.needsInstallForPush === true;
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
          The browser asks once per site, and a block is hard to undo. The SDK&apos;s soft prompt
          explains first and opens the browser prompt only on Allow. Registering in step 3 asks too.
        </p>
      }
      code={
        <div className="space-y-3">
          <CodeBlock title="permission.ts" code={permissionSnippet()} />
          <CodeBlock title="soft-ask.ts" code={softAskSnippet()} />
        </div>
      }
    >
      {needsInstall && <InstallHint onShow={onShowInstallGuide} canShow={canSoftAsk} />}
      {needsInstall ? null : noPush || permission === 'unsupported' ? (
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
        <div className="flex flex-wrap items-center gap-3">
          <Button
            onClick={onSoftAsk}
            loading={softAsking}
            disabled={permission === 'checking' || !canSoftAsk || requesting}
          >
            Ask with a soft prompt
          </Button>
          <Button
            variant="secondary"
            onClick={onRequest}
            loading={requesting}
            disabled={permission === 'checking' || softAsking}
          >
            Show the browser prompt
          </Button>
          {!canSoftAsk && (
            <p className="w-full text-xs text-ink-muted">
              The soft prompt needs the App ID and public key from step 1.
            </p>
          )}
        </div>
      )}
      {error && permission !== 'denied' && <ErrorCallout message={error} step="permission" />}
    </Step>
  );
}
