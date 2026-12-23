import React from 'react';
import { ButtonLink, CopyButton } from '@/components/ui';
import { DispatchScene } from './DispatchScene';

const INSTALL = 'npm install vibe-message';

export const Hero: React.FC = () => (
  <section aria-labelledby="hero-heading" className="overflow-x-clip">
    <div className="mx-auto grid max-w-page items-center gap-14 px-4 pb-20 pt-10 sm:px-6 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-12 lg:pb-28 lg:pt-20">
      <div className="max-w-xl">
        <h1
          id="hero-heading"
          className="font-display text-[2.875rem] font-normal leading-[1.02] tracking-[-0.015em] text-ink sm:text-6xl lg:text-[5.25rem]"
        >
          Send web push from your server in one call.
        </h1>
        <p className="mt-6 max-w-prose text-base text-ink-soft sm:text-lg">
          Add the SDK to your site, register each browser against your own user ids, then call{' '}
          <code className="rounded bg-raised px-1.5 py-0.5 font-mono text-[0.85em] text-ink">
            server.notification()
          </code>{' '}
          from your backend. Vibe Message signs it with VAPID, queues it, delivers it and tells you
          which devices got it.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink to="/signup" size="lg">
            Create free account
          </ButtonLink>
          <ButtonLink to="/docs" size="lg" variant="secondary">
            Read the docs
          </ButtonLink>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="inline-flex h-10 items-center gap-2 rounded-control border border-line bg-surface pl-3 pr-1 font-mono text-xs text-ink">
            <span className="select-none text-ink-muted" aria-hidden>
              $
            </span>
            <span>{INSTALL}</span>
            <CopyButton value={INSTALL} label="Copy install command" />
          </div>
          <p className="text-sm text-ink-muted">Free hosted tier. Self-host with Docker.</p>
        </div>
      </div>

      <figure className="m-0">
        <DispatchScene />
        <figcaption className="sr-only">
          A server call sends a notification. Vibe Message queues it and delivers it to the same
          user&apos;s laptop and phone, and both devices report it as delivered.
        </figcaption>
      </figure>
    </div>
  </section>
);
