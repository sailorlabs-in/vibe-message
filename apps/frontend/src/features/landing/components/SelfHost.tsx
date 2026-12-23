import React from 'react';
import { RiCheckLine } from '@remixicon/react';
import { ButtonLink, CodeBlock, buttonClass } from '@/components/ui';

const GUIDE_URL = 'https://github.com/sailorlabs-in/vibe-message/blob/main/SELF_HOSTING.md';

const POINTS = [
  'Your devices, notifications and keys stay in your own Postgres and Redis.',
  'Sign-ups are approved automatically, with no app or cron-job limits.',
  'The gateway checks your enterprise license key when it boots.',
  'The same SDK works against it: point baseUrl at your host.',
];

const CONTAINERS = [
  { name: 'gateway', role: 'API, Swagger docs and the web console' },
  { name: 'worker', role: 'Delivery, schedules, drips, cron jobs and email' },
  { name: 'postgres', role: 'All data' },
  { name: 'redis', role: 'Queues and cache' },
];

export const SelfHost: React.FC = () => (
  <section
    id="self-host"
    aria-labelledby="self-host-heading"
    className="scroll-mt-16 bg-rail text-rail-fg"
  >
    <div className="mx-auto grid max-w-page gap-12 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-20">
      <div>
        <h2
          id="self-host-heading"
          className="font-display text-4xl font-normal tracking-[-0.01em] sm:text-5xl"
        >
          Run the whole stack on your own servers
        </h2>
        <p className="mt-4 max-w-prose text-base text-rail-muted">
          The self-hosted build is the same platform in four containers, started with one Docker
          Compose file. Request a license key from the Enterprise tab of your profile, add it to
          your environment, and start it.
        </p>
        <ul className="mt-8 space-y-3">
          {POINTS.map((p) => (
            <li key={p} className="flex gap-3 text-sm">
              <RiCheckLine size={18} className="mt-0.5 shrink-0 text-rail-muted" aria-hidden />
              <span>{p}</span>
            </li>
          ))}
        </ul>
        <div className="mt-10 flex flex-wrap gap-3">
          <a
            href={GUIDE_URL}
            target="_blank"
            rel="noreferrer"
            className={buttonClass('primary', 'lg')}
          >
            Read the self-hosting guide
          </a>
          <ButtonLink
            to="/signup"
            size="lg"
            variant="ghost"
            className="!text-rail-fg hover:!bg-rail-hover"
          >
            Create an account
          </ButtonLink>
        </div>
      </div>

      <div className="min-w-0 space-y-6">
        <CodeBlock
          samples={[
            {
              label: 'Start it',
              language: 'bash',
              code: `cd selfhosted
cp .env.sample .env
# set ENTERPRISE_KEY, JWT_SECRET, VAPID keys
# and the first super admin
docker compose up -d`,
            },
            {
              label: 'Point the SDK at it',
              language: 'ts',
              code: `const client = initNotificationClient({
  appId: 'app_your_app_id',
  publicKey: 'your-public-key',
  baseUrl: 'https://push.yourcompany.com/api',
});`,
            },
          ]}
        />
        <dl className="divide-y divide-rail-line rounded-panel border border-rail-line">
          {CONTAINERS.map((c) => (
            <div key={c.name} className="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 px-4 py-3">
              <dt className="font-mono text-xs text-rail-fg">{c.name}</dt>
              <dd className="text-sm text-rail-muted">{c.role}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  </section>
);
