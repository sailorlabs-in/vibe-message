import React from 'react';
import { Callout, CodeBlock } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  M,
  OptionTable,
  Prose,
  SimpleTable,
} from '@/features/docs/components/DocBlocks';
import { INIT_SAMPLES } from '@/features/docs/samples';
import { SW_TEMPLATE } from '@/features/docs/swTemplate';

export const ServiceWorker: React.FC = () => (
  <DocSection id="service-worker">
    <Prose>
      <p>
        Browsers deliver push messages to a service worker, not to your page. The SDK ships a
        ready-made one that you keep in your own project, so you can read and change it. It does
        three jobs: show notifications (or pass them to an open tab), handle clicks, and report
        delivery back to the API.
      </p>
    </Prose>

    <DocHeading id="sw-generate" />
    <CodeBlock samples={INIT_SAMPLES} />
    <Prose>
      <p>
        <code>init</code> is the CLI’s only command; anything else prints the usage line and exits
        with code 1. It writes <code>push-sw.js</code> into the first folder that exists, in this
        order:
      </p>
    </Prose>
    <SimpleTable
      caption="Where init writes the file"
      headers={['Folder', 'Typical project']}
      codeColumn={0}
      rows={[
        ['public/', 'Vite, Create React App, Next.js, Nuxt, SvelteKit (static/ for SvelteKit)'],
        ['out/', 'Static exports (used only when there is no public/)'],
        ['dist/', 'Build output (used only when there is no public/ or out/)'],
        ['static/', 'Projects that serve a static/ folder'],
        ['./', 'Plain HTML sites: the current folder'],
      ]}
    />
    <Callout tone="signal" title="Check where it landed">
      Without a <M>public/</M> folder the file can end up in a build folder such as <M>dist/</M>,
      which your next build wipes. Create <M>public/</M> first, or move the file to wherever your
      site serves static files from its root. Running init again overwrites the file without asking.
    </Callout>

    <DocHeading id="sw-push" />
    <Prose>
      <p>
        On every <code>push</code> event the worker parses the JSON payload (an unparsable payload
        becomes an empty object), reads <code>notificationLogId</code>, and parses <code>data</code>{' '}
        if it is a JSON string. Then it takes the first case that applies:
      </p>
    </Prose>
    <SimpleTable
      caption="Push handler cases"
      headers={['Case', 'What happens', 'Reported as']}
      rows={[
        [
          <>
            <M>silent: true</M>
          </>,
          <>
            Posts <M>{'{ type: "SILENT_MESSAGE", data }'}</M> to every open window of your site. No
            notification is shown.
          </>,
          <>
            <M>DELIVERED</M>, even if no window was open
          </>,
        ],
        [
          'A window is visible or focused',
          <>
            Posts <M>{'{ type: "FOREGROUND_MESSAGE", payload }'}</M> to that one window, with{' '}
            <M>title</M> (default <M>Notification</M>), <M>body</M> (default empty), <M>icon</M>{' '}
            (default <M>/icon.png</M>) and <M>data</M>. No system notification.
          </>,
          <>
            <M>DELIVERED</M>
          </>,
        ],
        [
          'Otherwise',
          <>
            Calls <M>showNotification</M> with the title, body, icon (default <M>/icon.png</M>),{' '}
            <M>image</M>, badge (default <M>/badge.png</M>), tag (default{' '}
            <M>vibe-message-notification</M>) and the other <DocLink to="rich">rich fields</DocLink>{' '}
            of the payload, including action buttons.
          </>,
          <>
            <M>DELIVERED</M>, or <M>FAILED</M> with <M>SW_SHOW_NOTIFICATION_ERROR</M>
          </>,
        ],
      ]}
    />
    <Prose>
      <p>
        If anything throws, the worker reports <code>FAILED</code> with{' '}
        <code>SW_PROCESS_ERROR: …</code>. Reports go to <code>POST {'{baseUrl}'}/sdk/track</code>; a
        payload without <code>notificationLogId</code> (for example one you sent with your own
        tooling) is shown but not reported.
      </p>
      <p>
        “Visible” means <code>visibilityState === "visible"</code> or <code>focused</code>, so a
        window that is open on a second screen but not focused still counts as foreground. The
        worker also checks windows it doesn’t control yet (<code>includeUncontrolled</code>), so a
        tab opened before the worker activated still receives messages.
      </p>
    </Prose>

    <DocHeading id="sw-click" />
    <Prose>
      <p>
        On <code>notificationclick</code> the worker closes the notification and resolves the
        clicked button’s <code>url</code>, else <code>click_action</code> (default <code>/</code>),
        against your site’s origin. It reports the click (and the action id) to{' '}
        <code>POST /sdk/track-event</code>. Then:
      </p>
      <ol>
        <li>
          If a window is already on exactly that URL, it posts{' '}
          <code>{'{ type: "BACKGROUND_MESSAGE", payload }'}</code> to it and focuses it.
        </li>
        <li>
          Otherwise, if any window of your site is open, it posts the same message, navigates that
          window to the URL and focuses it.
        </li>
        <li>Otherwise it opens a new window on the URL and posts the message to it.</li>
      </ol>
      <p>
        <code>payload</code> here is the notification’s stored data: <code>click_action</code> plus
        your custom <code>data</code> fields, not the title and body. In cases 2 and 3 the message
        is posted before the new page has loaded, so your <code>onBackgroundMessage</code> callback
        may never see it.
      </p>
      <p>
        Since 1.2 it also posts <code>{'{ type: "NOTIFICATION_CLICK", event }'}</code> with the
        action, URL and full payload, which reaches{' '}
        <DocLink to="sub-clicks">onNotificationClick</DocLink>. Closing a notification without
        clicking reports <code>DISMISSED</code>, and <code>pushsubscriptionchange</code> reports a
        rotated subscription (see <DocLink to="sub-refresh">subscription refresh</DocLink>).
      </p>
    </Prose>

    <DocHeading id="sw-lifecycle" />
    <Prose>
      <p>
        The worker calls <code>skipWaiting()</code> on <code>install</code> and{' '}
        <code>clients.claim()</code> on <code>activate</code>. A new version of the file takes over
        immediately, including tabs that are already open, without waiting for them to close.
      </p>
    </Prose>

    <DocHeading id="sw-scope" />
    <Prose>
      <p>
        You never register the worker yourself. <code>registerDevice</code> registers{' '}
        <code>serviceWorkerPath</code> (default <code>/push-sw.js</code>) with{' '}
        <code>?baseUrl=</code> and your client’s <code>baseUrl</code> appended, the scope{' '}
        <code>serviceWorkerScope</code> (default <code>/</code>),{' '}
        <code>updateViaCache: "none"</code> and <code>type: "classic"</code>. The worker reads that
        parameter from its own URL to know where to send delivery reports.
      </p>
      <ul>
        <li>
          If the worker is registered without the parameter it falls back to{' '}
          <code>http://localhost:3000/api</code>, and every delivery report fails. That is why you
          should let the SDK register it.
        </li>
        <li>
          A worker can only control pages at or below its own folder. To serve it from{' '}
          <code>/static/push-sw.js</code> and still control the whole site, send the response header{' '}
          <code>Service-Worker-Allowed: /</code>; otherwise use scope <code>/static/</code>.
        </li>
        <li>
          There is one service worker per scope. Registering <code>push-sw.js</code> at{' '}
          <code>/</code> replaces any other worker your site has at <code>/</code> (a PWA or Workbox
          worker, for example). If you have one, see the next section.
        </li>
        <li>
          Changing <code>baseUrl</code> changes the script URL, so the browser installs the worker
          again. That is harmless.
        </li>
      </ul>
    </Prose>

    <DocHeading id="sw-own" />
    <Prose>
      <p>
        If your site already has a service worker, merge the push handlers into it instead of
        running two workers for the same scope. Import the generated file from your worker and point
        the SDK at your worker:
      </p>
    </Prose>
    <CodeBlock
      samples={[
        {
          label: 'public/sw.js',
          language: 'js',
          code: `// Your existing worker (classic, not type: "module")
importScripts('/push-sw.js');

self.addEventListener('fetch', (event) => {
  // ...your caching logic
});`,
        },
        {
          label: 'client',
          language: 'ts',
          code: `await client.registerDevice({
  externalUserId: user.id,
  serviceWorkerPath: '/sw.js', // the SDK registers /sw.js?baseUrl=...
});`,
        },
      ]}
    />
    <Prose>
      <ul>
        <li>
          This works because <code>self.location</code> inside an imported script is your worker’s
          URL, which carries the <code>?baseUrl=</code> parameter the SDK added.
        </li>
        <li>
          The imported file also adds its <code>install</code> (skip waiting) and{' '}
          <code>activate</code> (claim clients) listeners to your worker.
        </li>
        <li>
          Don’t register <code>/sw.js</code> anywhere else without the same query string: two
          different script URLs for one scope make the browser swap workers back and forth.
        </li>
        <li>
          Module workers can’t use <code>importScripts</code>, and the SDK registers classic
          workers. If yours must be a module, copy the <code>push</code> and{' '}
          <code>notificationclick</code> handlers into it and set <code>baseUrl</code> as a
          constant.
        </li>
      </ul>
    </Prose>
    <Callout tone="signal" title="Registration retries can remove other workers">
      If registering the worker throws (seen with stale caches on macOS), <M>registerDevice</M>{' '}
      unregisters every service worker of your origin, waits 500 ms and tries once more with a
      cache-busting <M>&amp;t=</M> parameter. Any other worker your site uses stays unregistered
      until your own code registers it again.
    </Callout>

    <DocHeading id="sw-customise" />
    <Prose>
      <p>It is a plain JavaScript file, so change what you need. Common edits:</p>
      <ul>
        <li>
          Point the default <code>icon</code> and <code>badge</code> at files you serve, or add{' '}
          <code>/icon.png</code> (192×192 works well) and <code>/badge.png</code> (a monochrome
          96×96 image, used by Android) to <code>public/</code>.
        </li>
        <li>
          A notification without a <code>tag</code> in its payload gets{' '}
          <code>vibe-message-notification</code>, so a new one replaces the previous one. Send a{' '}
          <code>tag</code> per thread from your server (see{' '}
          <DocLink to="rich-fields">rich fields</DocLink>), or change the default here, to let them
          stack.
        </li>
        <li>
          Set <code>requireInteraction: true</code> to keep notifications on screen until the reader
          acts (desktop Chrome and Edge).
        </li>
        <li>
          Always show something in the foreground case if your page might not handle{' '}
          <code>FOREGROUND_MESSAGE</code>.
        </li>
      </ul>
      <p>
        Keep the <code>/sdk/track</code> calls and the three <code>postMessage</code> types (
        <code>FOREGROUND_MESSAGE</code>, <code>BACKGROUND_MESSAGE</code>,{' '}
        <code>SILENT_MESSAGE</code>): the client SDK listens for exactly those, and your history
        depends on the reports. The full generated file:
      </p>
    </Prose>
    <CodeBlock
      samples={{ label: 'push-sw.js', language: 'js', code: SW_TEMPLATE }}
      maxHeight={480}
    />
    <OptionTable
      label="Message type"
      hideType
      caption="Messages posted to your page"
      rows={[
        {
          name: 'FOREGROUND_MESSAGE',
          children: (
            <>
              <M>{'{ type, payload: { title, body, icon, data } }'}</M>. Delivered to{' '}
              <M>onMessage</M>.
            </>
          ),
        },
        {
          name: 'BACKGROUND_MESSAGE',
          children: (
            <>
              <M>{'{ type, payload: { click_action, ...data } }'}</M>. Delivered to{' '}
              <M>onBackgroundMessage</M>.
            </>
          ),
        },
        {
          name: 'SILENT_MESSAGE',
          children: (
            <>
              <M>{'{ type, data }'}</M>. Delivered to <M>onSilentMessage</M>.
            </>
          ),
        },
      ]}
    />
    <Prose>
      <p>
        See <DocLink to="payload-rendering">how browsers show it</DocLink> for what each option
        looks like on each platform.
      </p>
    </Prose>
  </DocSection>
);
