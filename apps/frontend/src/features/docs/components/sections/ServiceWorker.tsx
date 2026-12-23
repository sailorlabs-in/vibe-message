import React from 'react';
import { Callout, CodeBlock } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  OptionTable,
  Prose,
} from '@/features/docs/components/DocBlocks';
import { INIT_SAMPLES } from '@/features/docs/samples';

export const ServiceWorker: React.FC = () => (
  <DocSection id="service-worker">
    <Prose>
      <p>
        Browsers deliver push messages to a service worker, not to your page. Vibe Message gives you
        a ready-made one that you keep in your own project, so you can read and change it.
      </p>
    </Prose>

    <DocHeading id="sw-generate" />
    <CodeBlock samples={INIT_SAMPLES} />
    <Prose>
      <p>
        The command writes <code>push-sw.js</code> into <code>public/</code>. Without a{' '}
        <code>public</code> folder it uses the first of <code>out/</code>, <code>dist/</code> or{' '}
        <code>static/</code> that exists, and otherwise the current folder. Vite, Create React App
        and Next.js all serve <code>public/</code> from the site root, which is what the client
        expects by default (<code>/push-sw.js</code>, scope <code>/</code>).
      </p>
      <p>
        If you serve it from somewhere else, pass <code>serviceWorkerPath</code> and{' '}
        <code>serviceWorkerScope</code> to{' '}
        <DocLink to="client-register">
          <code>registerDevice</code>
        </DocLink>
        . A service worker only controls pages at or below its own path.
      </p>
    </Prose>
    <Callout tone="signal" title="Running init again overwrites the file">
      Commit your changes to <code className="font-mono text-xs">push-sw.js</code> before you
      regenerate it, or diff the new version against yours.
    </Callout>

    <DocHeading id="sw-behaviour" />
    <Prose>
      <p>For each push, the worker checks three cases in this order:</p>
    </Prose>
    <OptionTable
      label="Case"
      plainNames
      hideType
      caption="Service worker behaviour"
      rows={[
        {
          name: 'Silent push',
          children: (
            <>
              No notification is shown. Your custom <code className="font-mono text-xs">data</code>{' '}
              is posted to every open tab of your site and arrives in{' '}
              <code className="font-mono text-xs">onSilentMessage</code>.
            </>
          ),
        },
        {
          name: 'Tab visible',
          children: (
            <>
              A tab of your site is open and visible. No system notification is shown; the title,
              body, icon and data go to that tab’s{' '}
              <code className="font-mono text-xs">onMessage</code> callback so you can show your own
              toast.
            </>
          ),
        },
        {
          name: 'Otherwise',
          children: (
            <>
              The worker shows a system notification with the title, body, icon (default{' '}
              <code className="font-mono text-xs">/icon.png</code>), image and a badge (
              <code className="font-mono text-xs">/badge.png</code>).
            </>
          ),
        },
      ]}
    />
    <Prose>
      <p>
        In every case the worker then reports the outcome to <code>POST /sdk/track</code>, which
        turns the device’s log line into <em>Delivered</em> or <em>Failed</em> in your history (see{' '}
        <DocLink to="delivery">delivery and tracking</DocLink>).
      </p>
      <p>
        When the reader clicks a notification, the worker closes it and opens{' '}
        <code>click_action</code> (default <code>/</code>): it focuses a tab already on that URL, or
        navigates an open tab of your site there, or opens a new window. The tab then receives the
        notification’s data in <code>onBackgroundMessage</code>.
      </p>
      <p>
        The worker learns the API address from a <code>?baseUrl=</code> query parameter that{' '}
        <code>registerDevice</code> adds when it registers the worker. Let the SDK register it;
        don’t register <code>push-sw.js</code> yourself.
      </p>
    </Prose>

    <DocHeading id="sw-customise" />
    <Prose>
      <p>It is a plain JavaScript file, so change what you need. Common edits:</p>
      <ul>
        <li>
          Point the default <code>icon</code> and <code>badge</code> at files you actually serve, or
          add <code>/icon.png</code> and <code>/badge.png</code> to <code>public/</code>.
        </li>
        <li>
          Every notification uses the tag <code>vibe-message-notification</code>, so a new one
          replaces the previous one. Remove the <code>tag</code> option to let them stack.
        </li>
        <li>
          Set <code>requireInteraction: true</code> to keep notifications on screen until the reader
          acts on them (desktop browsers only).
        </li>
      </ul>
      <p>
        Keep the <code>/sdk/track</code> calls and the <code>notificationLogId</code> they send, and
        keep the three <code>postMessage</code> types (<code>FOREGROUND_MESSAGE</code>,{' '}
        <code>BACKGROUND_MESSAGE</code>, <code>SILENT_MESSAGE</code>). The client SDK listens for
        exactly those.
      </p>
    </Prose>
  </DocSection>
);
