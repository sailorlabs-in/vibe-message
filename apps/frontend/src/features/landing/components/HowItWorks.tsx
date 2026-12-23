import React from 'react';
import { Link } from 'react-router-dom';
import { CodeBlock, type CodeSample } from '@/components/ui';

interface Step {
  title: string;
  text: React.ReactNode;
  samples: CodeSample[];
}

const code = (s: string) => (
  <code className="rounded bg-raised px-1.5 py-0.5 font-mono text-[0.85em] text-ink">{s}</code>
);

const STEPS: Step[] = [
  {
    title: 'Install the SDK and generate the service worker',
    text: (
      <>
        {code('init')} finds your public folder (Vite, React, Next.js or plain HTML) and writes{' '}
        {code('push-sw.js')}, the worker that shows notifications while your site is closed and
        reports each delivery back.
      </>
    ),
    samples: [
      {
        label: 'Terminal',
        language: 'bash',
        code: 'npm install vibe-message\nnpx vibe-message init',
      },
    ],
  },
  {
    title: 'Register the browser for your user',
    text: (
      <>
        Call {code('registerDevice')} after sign-in with your own user id. The browser subscribes
        through the Push API and is stored as a device of that user, with its timezone. Call{' '}
        {code('unregisterDevice')} on sign-out.
      </>
    ),
    samples: [
      {
        label: 'client.ts',
        language: 'ts',
        code: `import { initNotificationClient } from 'vibe-message';

const client = initNotificationClient({
  appId: 'app_your_app_id',
  publicKey: 'your-public-key',
});

await client.registerDevice({ externalUserId: user.id });

// While a tab is open, handle pushes in the page
client.onMessage((payload) => console.log(payload));`,
      },
    ],
  },
  {
    title: 'Send from your server',
    text: (
      <>
        The server client encrypts each request with your secret key, so keep it on the backend.
        Target user ids, or leave {code('externalUsers')} out to reach every device of the app.
      </>
    ),
    samples: [
      {
        label: 'Notification',
        language: 'ts',
        code: `import { initServerClient } from 'vibe-message';

const server = initServerClient({
  appId: process.env.VIBE_APP_ID,
  secretKey: process.env.VIBE_SECRET_KEY,
});

await server.notification({
  notificationData: {
    title: 'Order #4821 shipped',
    body: 'Arrives Thursday by 6 pm.',
    click_action: 'https://shop.example.com/orders/4821',
  },
  externalUsers: ['user_42'],
});`,
      },
      {
        label: 'Silent',
        language: 'ts',
        code: `// No banner: the page receives the data in client.onSilentMessage()
await server.silentNotification({
  data: { action: 'SYNC_CART', cartId: 'c_981' },
  externalUsers: ['user_42'],
});`,
      },
    ],
  },
];

export const HowItWorks: React.FC = () => (
  <section
    id="how-it-works"
    aria-labelledby="how-heading"
    className="scroll-mt-16 border-t border-line"
  >
    <div className="mx-auto grid max-w-page gap-12 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:gap-20">
      <div className="lg:sticky lg:top-24 lg:self-start">
        <h2
          id="how-heading"
          className="font-display text-4xl font-normal tracking-[-0.01em] text-ink sm:text-5xl"
        >
          Three steps to your first push
        </h2>
        <p className="mt-4 text-base text-ink-soft">
          Start by creating an app in the dashboard. It gives you an app id, a public key for the
          browser and a secret key for your server.
        </p>
        <p className="mt-4 text-sm text-ink-soft">
          Every option is in the{' '}
          <Link to="/docs" className="font-semibold text-primary hover:underline">
            SDK reference
          </Link>
          .
        </p>
      </div>

      <ol className="relative space-y-14">
        {STEPS.map((step, i) => (
          <li
            key={step.title}
            className="relative grid gap-4 sm:grid-cols-[2.5rem_minmax(0,1fr)] sm:gap-6"
          >
            {i < STEPS.length - 1 && (
              <span
                aria-hidden
                className="absolute bottom-[-3.5rem] left-5 top-12 hidden w-px bg-line sm:block"
              />
            )}
            <span
              aria-hidden
              className="flex h-10 w-10 items-center justify-center rounded-control border border-line-strong bg-surface text-sm font-bold tabular text-ink"
            >
              {i + 1}
            </span>
            <div className="min-w-0">
              <h3 className="text-xl font-bold text-ink">
                <span className="sr-only">Step {i + 1}: </span>
                {step.title}
              </h3>
              <p className="mt-2 max-w-prose text-base text-ink-soft">{step.text}</p>
              <CodeBlock samples={step.samples} className="mt-5" />
            </div>
          </li>
        ))}
      </ol>
    </div>
  </section>
);
