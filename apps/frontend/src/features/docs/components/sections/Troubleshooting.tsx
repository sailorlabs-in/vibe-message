import React from 'react';
import { CodeBlock } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  M,
  Prose,
  SimpleTable,
} from '@/features/docs/components/DocBlocks';

const FOREGROUND_SYSTEM = `// Show a system notification even while the page is open
client.onMessage(async (n) => {
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification(n.title, { body: n.body, icon: n.icon, data: n.data });
});`;

export const Troubleshooting: React.FC = () => (
  <DocSection id="troubleshooting">
    <Prose>
      <p>
        Most problems show up in one of three places: the browser console of your page, the
        app&apos;s History tab (per-device statuses and errors), and the Subscribers tab. Check them
        in that order.
      </p>
    </Prose>

    <DocHeading id="faq-nothing-in-foreground" />
    <Prose>
      <p>
        That is by design. When a tab of your site is visible or focused, the service worker hands
        the message to <code>onMessage</code> instead of showing a system notification, and still
        reports it as <em>Delivered</em>. Without an <code>onMessage</code> handler, nothing
        appears. Handle it with a toast or banner, test with the tab in the background, or show a
        system notification yourself:
      </p>
    </Prose>
    <CodeBlock samples={{ label: 'foreground.ts', language: 'ts', code: FOREGROUND_SYSTEM }} />

    <DocHeading id="faq-permission" />
    <Prose>
      <p>
        <code>registerDevice</code> rejects with <code>Notification permission denied</code> when
        the user blocks the prompt, or blocked it before: once blocked, browsers never ask again.
        The user has to allow notifications for your site in the browser&apos;s site settings (the
        icon left of the address). Check <code>Notification.permission</code> first and explain this
        instead of showing a button that cannot work.
      </p>
      <ul>
        <li>
          Ask from a click. Safari and Firefox ignore prompts that are not triggered by a user
          gesture, and Chrome quietly blocks sites that prompt on load too often.
        </li>
        <li>
          Check the operating system too: on macOS and Windows the browser itself needs permission
          to show notifications, and focus or do-not-disturb modes hide them without any error.
        </li>
        <li>Private and incognito windows usually cannot subscribe to push at all.</li>
      </ul>
    </Prose>

    <DocHeading id="faq-no-sw" />
    <Prose>
      <p>
        Open <code>/push-sw.js</code> on your site in a new tab. You should see JavaScript.
      </p>
    </Prose>
    <SimpleTable
      caption="Service worker registration problems"
      headers={['Symptom', 'Cause', 'Fix']}
      rows={[
        [
          '404, or your HTML page instead of the script',
          'The file is not in the folder your server publishes. Single-page apps serve index.html for unknown paths, and the browser then reports an unsupported MIME type.',
          <>
            Run <M>npx vibe-message init</M> in the project that serves your pages, or pass{' '}
            <M>serviceWorkerPath</M>.
          </>,
        ],
        [
          'Service workers are not supported in this browser',
          'The page is not on HTTPS (localhost is the only exception), or the browser is in a private mode.',
          'Serve the page over HTTPS.',
        ],
        [
          'A SecurityError about the scope',
          'The script lives in a sub-folder but asks for a wider scope.',
          <>
            Serve it from the root, or send <M>Service-Worker-Allowed: /</M> with it.
          </>,
        ],
        [
          'Your other service worker disappears',
          'When registration fails, the SDK unregisters every service worker of the origin and retries once.',
          'Fix the cause above; combine both workers into one file (see own service worker).',
        ],
        [
          'Old behaviour after you changed push-sw.js',
          'A CDN or browser cache serves the old file.',
          <>
            Send <M>Cache-Control: no-cache</M> for <M>/push-sw.js</M>; the SDK already asks the
            browser to bypass its HTTP cache.
          </>,
        ],
      ]}
    />
    <Prose>
      <p>
        See <DocLink to="sw-own">use your own service worker</DocLink> when the site already has
        one.
      </p>
    </Prose>

    <DocHeading id="faq-ios" />
    <Prose>
      <p>On iPhone and iPad, web push only works for installed web apps:</p>
      <ol>
        <li>iOS or iPadOS 16.4 or later.</li>
        <li>
          A web app manifest with <code>{'"display": "standalone"'}</code> (or{' '}
          <code>fullscreen</code>), linked from your pages.
        </li>
        <li>The user adds the site to the Home Screen with Share, Add to Home Screen.</li>
        <li>
          <code>registerDevice</code> runs from a tap inside the installed app, not in a Safari tab.
        </li>
      </ol>
      <p>
        In a normal Safari tab on iOS, <code>PushManager</code> does not exist and{' '}
        <code>registerDevice</code> rejects with{' '}
        <code>Push notifications are not supported in this browser</code>. The installed app is a
        separate device from Safari, with its own subscription.
      </p>
    </Prose>

    <DocHeading id="faq-browsers" />
    <SimpleTable
      caption="Browser support and quirks"
      headers={['Browser', 'Supported from', 'Worth knowing']}
      rows={[
        [
          'Chrome, Edge',
          'Chrome 50, Edge 17',
          'A push that does not show a notification (silent, or handled by an open tab) may make Chrome show its own "site updated in the background" notification.',
        ],
        [
          'Firefox',
          'Firefox 44',
          'Prompts only from a user gesture. Background pushes that show nothing count against a quota, after which the subscription is dropped.',
        ],
        [
          'Safari on macOS',
          'Safari 16 on macOS 13',
          'Prompts only from a user gesture. Shows the site icon rather than the payload icon, and no images. Repeated pushes that show nothing get the subscription revoked.',
        ],
        [
          'Safari on iOS and iPadOS',
          '16.4, installed web apps only',
          'Same rules as Safari on macOS, plus the installation steps above.',
        ],
        [
          'Brave',
          'Off by default',
          'Users must turn on "Use Google services for push messaging" in settings; until then subscribing fails.',
        ],
        ['Opera', 'Opera 42 on desktop', 'Behaves like Chrome.'],
      ]}
    />
    <Prose>
      <p>
        The browser rule behind the last two columns: subscriptions are created with{' '}
        <code>userVisibleOnly: true</code>, a promise to show a notification for every push. Use
        silent pushes sparingly, especially for Safari users. What each browser does with icons,
        images and actions is under <DocLink to="payload-rendering">how browsers show it</DocLink>.
      </p>
    </Prose>

    <DocHeading id="faq-wrong-key" />
    <Prose>
      <p>
        <code>payload.invalid-encryption</code> means the payload does not decrypt with the key the
        server expects for that App ID.
      </p>
      <ul>
        <li>
          In the browser: check the public key. On the server: check the secret key, and whether
          someone rotated it.
        </li>
        <li>
          Both keys start with <code>sk_</code> and look alike. Compare them with the app&apos;s
          Overview tab; a common mistake is the public key in the server SDK.
        </li>
        <li>
          Check that the App ID and the key belong to the same app, and to the same installation
          (hosted or self-hosted).
        </li>
        <li>
          Without the SDK: make sure you encrypt the JSON string with the passphrase format (see{' '}
          <DocLink to="enc-transit">request encryption</DocLink>), not raw AES with a key and IV.
        </li>
      </ul>
    </Prose>

    <DocHeading id="faq-app-not-found" />
    <Prose>
      <p>
        <code>app.not-found</code> (404) from an SDK or send route has four usual causes:
      </p>
      <ul>
        <li>a typo in the App ID, or an ID copied from another app;</li>
        <li>
          the app is switched off in its Settings tab (turn it back on; it works again at once);
        </li>
        <li>the app was deleted;</li>
        <li>
          the app lives on a self-hosted install but the client has no <code>baseUrl</code>, so it
          asks the hosted service (see{' '}
          <DocLink to="faq-self-hosted-url">self-hosted baseUrl</DocLink>).
        </li>
      </ul>
    </Prose>

    <DocHeading id="faq-missing-device" />
    <Prose>
      <ol>
        <li>
          Open the app&apos;s Subscribers tab and look for a device with exactly that user id. Ids
          are case-sensitive strings: <code>&quot;42&quot;</code> and{' '}
          <code>&quot;user_42&quot;</code> are different users. Always send strings.
        </li>
        <li>
          Open the notification in History. No line for the user means they had no active device at
          send time. <em>Failed</em> lines carry the reason (see{' '}
          <DocLink to="delivery-expired">push service answers</DocLink>).
        </li>
        <li>
          <em>Sent</em> but nothing on screen: the browser is offline or asleep, the operating
          system hides notifications, or the tab was open and nobody handled <code>onMessage</code>.
        </li>
        <li>
          <em>Delivered</em> but nothing on screen: a focus mode, or a newer notification replaced
          it (see below).
        </li>
      </ol>
    </Prose>

    <DocHeading id="faq-expired" />
    <Prose>
      <p>
        Many <code>SUBSCRIPTION_EXPIRED</code> failures are normal over time: users clear site data,
        revoke permission or reinstall browsers, and browsers rotate subscriptions. These devices
        are deactivated automatically, so there is nothing to clean up.
      </p>
      <ul>
        <li>
          Call <code>registerDevice</code> on every sign-in when permission is already granted. It
          renews the subscription and brings the device back.
        </li>
        <li>
          Many expiries among Safari or Firefox users point to pushes that show nothing (silent or
          foreground-only); see the browser table above.
        </li>
        <li>
          <code>PERMANENT_ERROR</code> with a 404 is not deactivated automatically. Ask those users
          to register again, or clear the subscribers list.
        </li>
      </ul>
    </Prose>

    <DocHeading id="faq-vapid" />
    <Prose>
      <p>
        Symptom: every device registered before a certain moment fails with a 401 or 403{' '}
        <code>PERMANENT_ERROR</code>, while new registrations work. Each subscription is bound to
        the VAPID public key it was created with, and the key changed:
      </p>
      <ul>
        <li>
          the keys were generated automatically and Redis was wiped, so a new pair was generated;
        </li>
        <li>
          someone changed <code>VAPID_PUBLIC_KEY</code> and <code>VAPID_PRIVATE_KEY</code>;
        </li>
        <li>
          the gateway and the worker have different keys configured (then every push fails, not just
          old ones).
        </li>
      </ul>
      <p>
        Restore the old pair if you still have it. Otherwise each browser recovers the next time
        your page calls <code>registerDevice</code>: the SDK notices the new key, subscribes again
        and updates the device. To avoid it, set fixed keys in both containers (see{' '}
        <DocLink to="config-vapid">VAPID keys</DocLink>).
      </p>
    </Prose>

    <DocHeading id="faq-cors" />
    <Prose>
      <p>
        SDK, send and health routes accept requests from any origin, so a CORS error there almost
        always hides another problem:
      </p>
      <ul>
        <li>
          The <code>baseUrl</code> is wrong, for example without <code>/api</code>, and the request
          hits a page that sends no CORS headers. Open the URL from the console error directly.
        </li>
        <li>
          A proxy or firewall in front of a self-hosted install answers instead of the gateway.
        </li>
        <li>
          On a hosted dashboard clone or your own frontend, dashboard routes only accept the origins
          in <code>ALLOWED_ORIGINS</code>; self-hosted installs accept every origin.
        </li>
      </ul>
    </Prose>

    <DocHeading id="faq-self-hosted-url" />
    <Prose>
      <p>
        Both SDK clients default to the hosted service. With a self-hosted install, pass{' '}
        <code>baseUrl: &apos;https://your-host/api&apos;</code> to{' '}
        <code>initNotificationClient</code> and <code>initServerClient</code>; without it they
        answer <code>app.not-found</code>.
      </p>
      <p>
        The service worker gets the address from its script URL (<code>?baseUrl=…</code>), which{' '}
        <code>registerDevice</code> adds. A worker registered any other way reports receipts to{' '}
        <code>http://localhost:3000/api</code>, and logs stay at <em>Sent</em>. Call{' '}
        <code>registerDevice</code> again to re-register it with the right URL, or add the parameter
        where you register your own worker.
      </p>
    </Prose>

    <DocHeading id="faq-replaced" />
    <Prose>
      <p>
        The generated service worker gives every notification the same tag,{' '}
        <code>vibe-message-notification</code>, so the newest one replaces the one before it, and
        the replacement does not make a sound again. Edit the <code>tag</code> option in{' '}
        <code>push-sw.js</code> (for example use the log id) to keep them all, and add{' '}
        <code>renotify: true</code> if a replacement should alert again (see{' '}
        <DocLink to="sw-customise">customise it</DocLink>).
      </p>
    </Prose>

    <DocHeading id="faq-scheduled" />
    <Prose>
      <p>
        Check that a worker is running: scheduled notifications are sent by the worker, either by
        their delayed job or by the per-minute scheduler. A notification whose time passed while no
        worker was running is sent within a minute of a worker starting, unless its time is more
        than 24 hours in the past. See{' '}
        <DocLink to="scheduling-issue">how each push is sent once</DocLink>.
      </p>
    </Prose>
  </DocSection>
);
