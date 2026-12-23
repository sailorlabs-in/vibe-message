import React from 'react';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import { DocHeading, DocLink, DocSection, Prose } from '@/features/docs/components/DocBlocks';

const BROWSERS = [
  { name: 'Chrome, Edge', version: '50+' },
  { name: 'Firefox', version: '44+' },
  { name: 'Opera', version: '37+' },
  { name: 'Safari', version: '16+ (macOS 13+), iOS and iPadOS 16.4+' },
];

export const Troubleshooting: React.FC = () => (
  <DocSection id="troubleshooting">
    <DocHeading id="faq-nothing-in-foreground" />
    <Prose>
      <p>
        That is by design. While a tab of your site is visible, the service worker hands the message
        to <code>onMessage</code> instead of showing a system notification. Handle it with a toast
        or banner, or test with the tab in the background. History still shows the device as{' '}
        <em>Delivered</em>.
      </p>
    </Prose>

    <DocHeading id="faq-permission" />
    <Prose>
      <p>
        Once someone blocks notifications, the browser won’t ask again and{' '}
        <code>registerDevice</code> rejects with <code>Notification permission denied</code>. They
        have to allow notifications for your site in the browser’s site settings (the icon left of
        the address). Check <code>Notification.permission</code> first and explain this instead of
        showing a button that can’t work.
      </p>
      <p>
        Also check the operating system: on macOS and Windows the browser itself needs permission to
        show notifications, and focus or do-not-disturb modes hide them.
      </p>
    </Prose>

    <DocHeading id="faq-ios" />
    <Prose>
      <p>
        On iPhone and iPad, web push works only for sites added to the Home Screen, on iOS and
        iPadOS 16.4 or later. Your site needs a web app manifest with{' '}
        <code>{'"display": "standalone"'}</code>, and <code>registerDevice</code> must run from a
        tap inside the installed app. Supported browsers:
      </p>
    </Prose>
    <Table framed aria-label="Browser support">
      <THead>
        <TR>
          <TH>Browser</TH>
          <TH>Version</TH>
        </TR>
      </THead>
      <TBody>
        {BROWSERS.map((b) => (
          <TR key={b.name}>
            <TD className="font-semibold">{b.name}</TD>
            <TD className="tabular text-sm text-ink-soft">{b.version}</TD>
          </TR>
        ))}
      </TBody>
    </Table>

    <DocHeading id="faq-wrong-key" />
    <Prose>
      <p>
        <code>payload.invalid-encryption</code> means the key used to encrypt doesn’t belong to the
        App ID. In the browser, check the public key; on the server, check the secret key and
        whether it was rotated. The two keys can look alike, so compare them with the app’s overview
        tab.
      </p>
    </Prose>

    <DocHeading id="faq-inactive" />
    <Prose>
      <p>
        The error <code>app is not activated</code> (<code>app.inactive</code>) means the app is
        switched off. Turn it back on in the app’s settings; registrations and sends work again at
        once.
      </p>
    </Prose>

    <DocHeading id="faq-missing-device" />
    <Prose>
      <ul>
        <li>
          Open the app’s Subscribers tab and look for an active device with exactly that user id.
          Ids are case-sensitive strings: <code>&quot;42&quot;</code> and{' '}
          <code>&quot;user_42&quot;</code> are different users.
        </li>
        <li>
          Open the notification in History. <em>Failed</em> lines carry the reason (see{' '}
          <DocLink to="delivery-failures">failures and retries</DocLink>). A device that expired is
          deactivated and needs to register again.
        </li>
        <li>No line for the user at all means they had no active device when it was sent.</li>
      </ul>
    </Prose>

    <DocHeading id="faq-replaced" />
    <Prose>
      <p>
        The generated service worker gives every notification the same tag, so the newest one
        replaces the one before it. Remove the <code>tag</code> option in <code>push-sw.js</code> to
        keep them all (see <DocLink to="sw-customise">customising it</DocLink>).
      </p>
    </Prose>

    <DocHeading id="faq-sw-path" />
    <Prose>
      <p>
        Open <code>/push-sw.js</code> on your site. If you get a 404, or your app’s HTML page
        (single-page apps often serve <code>index.html</code> for unknown paths, and the browser
        then reports an unsupported MIME type), the file isn’t where the client looks. Run{' '}
        <code>npx vibe-message init</code> in the project that serves your pages, or pass{' '}
        <code>serviceWorkerPath</code>. Service workers also need HTTPS, except on{' '}
        <code>localhost</code>.
      </p>
    </Prose>
  </DocSection>
);
