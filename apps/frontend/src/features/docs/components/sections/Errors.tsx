import React from 'react';
import { CodeBlock, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import { DocHeading, DocSection, Prose } from '@/features/docs/components/DocBlocks';

const CODES: Array<{ code: string; status: number; when: string }> = [
  {
    code: 'common.validation-error',
    status: 400,
    when: 'A field is missing or wrong, e.g. "notification.title is required". Details in errors.',
  },
  { code: 'payload.required', status: 400, when: 'The body has no appId or no payload.' },
  {
    code: 'payload.invalid-encryption',
    status: 400,
    when: 'The payload could not be decrypted: wrong key, or not in the CryptoJS format.',
  },
  { code: 'app.not-found', status: 404, when: 'No app has this App ID.' },
  {
    code: 'app.invalid-sdk-credentials',
    status: 403,
    when: 'The public key inside a device payload doesn’t match the app.',
  },
  { code: 'app.invalid-credentials', status: 403, when: 'The secret key doesn’t match the app.' },
  {
    code: 'app.inactive',
    status: 403,
    when: 'The app is switched off in the dashboard. Message: "app is not activated".',
  },
  { code: 'common.too-many-requests', status: 429, when: 'Rate limit reached. Slow down.' },
  {
    code: 'common.internal-error',
    status: 500,
    when: 'Something failed on the server. Quote the correlationId when you report it.',
  },
];

export const Errors: React.FC = () => (
  <DocSection id="errors">
    <DocHeading id="errors-format" />
    <Prose>
      <p>Every error, on every route, has the same body:</p>
    </Prose>
    <CodeBlock
      samples={{
        label: '400',
        language: 'json',
        code: `{
  "success": false,
  "statusCode": 400,
  "errorCode": "common.validation-error",
  "message": "notification.title is required",
  "path": "/api/push/send",
  "timestamp": "2026-05-25T14:30:00.000Z",
  "correlationId": "8f0c2a7e-…"
}`,
      }}
    />
    <Prose>
      <ul>
        <li>
          <code>message</code> is written for people: show it or log it.
        </li>
        <li>
          <code>errorCode</code> is stable: branch on it in code, never on the message text.
        </li>
        <li>
          Some validation errors add <code>errors</code>: a list of{' '}
          <code>{'{ field, message }'}</code>, one per invalid field.
        </li>
        <li>
          <code>correlationId</code> is also sent as the <code>x-request-id</code> response header.
          Server errors (5xx) never include internal details; the full error is logged under this
          id.
        </li>
      </ul>
    </Prose>

    <DocHeading id="errors-codes" />
    <Table framed aria-label="Common error codes">
      <THead>
        <TR>
          <TH>errorCode</TH>
          <TH>Status</TH>
          <TH>When</TH>
        </TR>
      </THead>
      <TBody>
        {CODES.map((c) => (
          <TR key={c.code}>
            <TD className="align-top">
              <code className="whitespace-nowrap font-mono text-xs font-semibold">{c.code}</code>
            </TD>
            <TD className="tabular align-top text-sm text-ink-soft">{c.status}</TD>
            <TD className="min-w-[14rem] align-top text-sm text-ink-soft">{c.when}</TD>
          </TR>
        ))}
      </TBody>
    </Table>

    <DocHeading id="errors-sdk" />
    <Prose>
      <p>
        The SDK turns a failed response into a thrown <code>Error</code> whose <code>message</code>{' '}
        is the API’s <code>message</code>. It doesn’t expose <code>errorCode</code>; call the REST
        API directly if your code needs to branch on it.
      </p>
      <p>
        <code>registerDevice</code> can also fail before any request is made, with{' '}
        <code>Service workers are not supported in this browser</code>,{' '}
        <code>Push notifications are not supported in this browser</code> or{' '}
        <code>Notification permission denied</code>.
      </p>
    </Prose>
  </DocSection>
);
