import React from 'react';
import { ERROR_DEFINITIONS, type ErrorCode } from '@vibe-message/shared-constants';
import { CodeBlock } from '@/components/ui';
import {
  Caption,
  DocHeading,
  DocLink,
  DocSection,
  M,
  Prose,
  SimpleTable,
} from '@/features/docs/components/DocBlocks';

/** Display names of the error code domains, in catalogue order. */
const DOMAINS: Record<string, string> = {
  common: 'General',
  payload: 'Encrypted payloads',
  app: 'Apps and members',
  notification: 'Notifications',
  device: 'Devices',
  drip: 'Drip campaigns',
  'cron-job': 'Cron jobs',
  auth: 'Sign-in and accounts',
  user: 'Users',
  license: 'Licences',
  system: 'System settings',
};

/** Behaviour worth knowing that the default message does not tell. */
const NOTES: Partial<Record<ErrorCode, React.ReactNode>> = {
  'common.validation-error': (
    <>
      The message names the field. Dashboard routes also add an <M>errors</M> list.
    </>
  ),
  'common.internal-error': 'Details are only in the server log, under the correlation id.',
  'payload.invalid-encryption':
    'Wrong key, rotated secret key, or a payload not in the CryptoJS format.',
  'app.not-found': 'Also returned by SDK and send routes when the app is switched off.',
  'app.inactive': (
    <>
      Not returned by the public routes today: switched-off apps answer <M>app.not-found</M>.
    </>
  ),
  'app.invalid-credentials': (
    <>
      Not returned by <M>/push/send</M> today: a wrong secret key gives{' '}
      <M>payload.invalid-encryption</M>.
    </>
  ),
  'app.invalid-sdk-credentials': 'The public key inside a register payload does not match.',
  'auth.account-not-approved': 'Pending or banned account on a route that needs approval.',
  'common.too-many-requests': 'Rate limit reached; wait for the window to pass.',
};

const GROUPS = Object.keys(DOMAINS).map((domain) => ({
  domain,
  codes: (Object.keys(ERROR_DEFINITIONS) as ErrorCode[]).filter(
    (code) => code.slice(0, code.indexOf('.')) === domain
  ),
}));

export const Errors: React.FC = () => (
  <DocSection id="errors">
    <DocHeading id="errors-format" />
    <Prose>
      <p>Every error, on every route, has the same body:</p>
    </Prose>
    <CodeBlock
      samples={[
        {
          label: 'SDK or send route',
          language: 'json',
          code: `{
  "success": false,
  "statusCode": 400,
  "errorCode": "common.validation-error",
  "message": "notification.title is required",
  "path": "/api/push/send",
  "timestamp": "2026-05-25T14:30:00.000Z",
  "correlationId": "8f0c2a7e-..."
}`,
        },
        {
          label: 'Dashboard route',
          language: 'json',
          code: `{
  "success": false,
  "statusCode": 400,
  "errorCode": "common.validation-error",
  "message": "email must be an email",
  "errors": [{ "field": "email", "message": "email must be an email" }],
  "path": "/api/auth/signup",
  "timestamp": "2026-05-25T14:30:00.000Z",
  "correlationId": "2b91d4c0-..."
}`,
        },
      ]}
    />
    <Prose>
      <ul>
        <li>
          <code>message</code> is written for people: show it or log it. It can be more specific
          than the default message in the catalogue below.
        </li>
        <li>
          <code>errorCode</code> is stable: branch on it in code, never on the message text. Codes
          are only ever added, never renamed or reused.
        </li>
        <li>
          <code>errors</code> appears only on <code>common.validation-error</code> from routes that
          validate a plain JSON body (the dashboard routes): one <code>{'{ field, message }'}</code>{' '}
          per problem. Encrypted routes put the problem in <code>message</code>.
        </li>
        <li>
          <code>correlationId</code> is also sent as the <code>x-request-id</code> response header.
          Server errors (5xx) never include internal details; the full error is logged under this
          id.
        </li>
      </ul>
    </Prose>

    <DocHeading id="errors-sdk" />
    <Prose>
      <p>
        The SDK turns a failed response into a thrown <code>Error</code> whose <code>message</code>{' '}
        is the API&apos;s <code>message</code>. It does not expose <code>errorCode</code> or the
        status; call the REST API directly if your code needs to branch on them.
      </p>
      <ul>
        <li>
          Browser errors raised before any request, such as a denied permission, are listed under{' '}
          <DocLink to="client-register-errors">client SDK errors</DocLink>.
        </li>
        <li>
          Server SDK errors, and which ones are worth retrying, are under{' '}
          <DocLink to="server-errors">server SDK errors</DocLink>.
        </li>
        <li>
          A network failure (DNS, TLS, timeout) reaches you as the <code>fetch</code> error itself,
          usually a <code>TypeError</code>.
        </li>
      </ul>
    </Prose>

    <DocHeading id="errors-catalogue" />
    <Prose>
      <p>
        Every error code the gateway can return, with its HTTP status and default message. The list
        is generated from the same source the server uses, so it is always complete.
      </p>
    </Prose>
    {GROUPS.filter((g) => g.codes.length > 0).map((g) => (
      <div key={g.domain} className="space-y-2">
        <Caption>{DOMAINS[g.domain]}</Caption>
        <SimpleTable
          caption={`${DOMAINS[g.domain]} error codes`}
          headers={['Error code', 'Status', 'Default message']}
          rows={g.codes.map((code) => [
            <M key="c">{code}</M>,
            String(ERROR_DEFINITIONS[code].status),
            <>
              {ERROR_DEFINITIONS[code].message}
              {NOTES[code] && (
                <span className="mt-1 block text-xs text-ink-muted">{NOTES[code]}</span>
              )}
            </>,
          ])}
        />
      </div>
    ))}
  </DocSection>
);
