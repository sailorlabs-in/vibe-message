import React, { useRef } from 'react';
import { RiCheckLine } from '@remixicon/react';
import { ButtonLink, CodeBlock, buttonClass } from '@/components/ui';
import { gsap, motion, useGSAP } from '@/lib/gsap';
import { HandNote } from './HandNote';
import { MaskedHeading } from './MaskedHeading';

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

export const SelfHost: React.FC = () => {
  const root = useRef<HTMLElement>(null);

  // Gentle parallax between the code block and the container list, and the four
  // containers come up one after another when the list scrolls in.
  useGSAP(
    () => {
      if (motion.reduced()) {
        return;
      }
      const q = gsap.utils.selector(root);
      const parallax = (target: Element[], from: number, to: number) =>
        gsap.fromTo(
          target,
          { y: from },
          {
            y: to,
            ease: 'none',
            scrollTrigger: {
              trigger: root.current,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.6,
            },
          }
        );
      if (window.matchMedia('(min-width: 1024px)').matches) {
        parallax(q('[data-parallax="code"]'), 36, -36);
        parallax(q('[data-parallax="list"]'), 72, -24);
      }

      const rows = q('[data-container]');
      gsap.set(q('[data-container-dot]'), { scale: 0 });
      gsap.set(q('[data-container-glow]'), { opacity: 0 });
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: q('[data-parallax="list"]')[0],
          start: 'top 80%',
          toggleActions: 'play play none none',
        },
      });
      rows.forEach((row, i) => {
        const r = gsap.utils.selector(row);
        const at = 0.2 + i * 0.32;
        tl.to(r('[data-container-glow]'), { opacity: 1, duration: 0.18 }, at)
          .to(
            r('[data-container-dot]'),
            { scale: 1, duration: 0.3, ease: 'back.out(3)' },
            at + 0.08
          )
          .to(r('[data-container-glow]'), { opacity: 0, duration: 0.5 }, at + 0.3);
      });
    },
    { scope: root }
  );

  return (
    <section
      ref={root}
      id="self-host"
      aria-labelledby="self-host-heading"
      className="scroll-mt-16 overflow-hidden bg-rail text-rail-fg"
    >
      <div className="mx-auto grid max-w-page gap-12 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-20">
        <div>
          <MaskedHeading
            id="self-host-heading"
            className="font-display text-4xl font-normal tracking-[-0.01em] sm:text-5xl"
          >
            Run the whole stack on your own servers
          </MaskedHeading>
          <p data-reveal className="mt-4 max-w-prose text-base text-rail-muted">
            The self-hosted build is the same platform in four containers, started with one Docker
            Compose file. Request a license key from the Enterprise tab of your profile, add it to
            your environment, and start it.
          </p>
          <ul className="mt-8 space-y-3">
            {POINTS.map((p) => (
              <li key={p} data-reveal className="flex gap-3 text-sm">
                <RiCheckLine size={18} className="mt-0.5 shrink-0 text-rail-muted" aria-hidden />
                <span>{p}</span>
              </li>
            ))}
          </ul>
          <div data-reveal className="mt-10 flex flex-wrap gap-3">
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
          <div data-parallax="code">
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
          </div>
          <div data-parallax="list">
            <ul
              aria-label="Containers"
              className="divide-y divide-rail-line overflow-hidden rounded-panel border border-rail-line"
            >
              {CONTAINERS.map((c) => (
                <li
                  key={c.name}
                  data-container
                  className="relative grid grid-cols-[6rem_minmax(0,1fr)_auto] items-center gap-4 px-4 py-3"
                >
                  <span
                    data-container-glow
                    aria-hidden
                    className="absolute inset-0 bg-rail-hover opacity-0"
                  />
                  <span className="relative font-mono text-xs text-rail-fg">{c.name}</span>
                  <span className="relative text-sm text-rail-muted">{c.role}</span>
                  <span className="relative inline-flex items-center gap-1.5 text-2xs text-rail-muted">
                    <span data-container-dot className="h-2 w-2 rounded-full bg-ok" />
                    <span className="hidden sm:inline">running</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-4 hidden justify-end sm:flex">
              <HandNote tone="onDark" arrow="up-left">
                your servers, your data
              </HandNote>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
