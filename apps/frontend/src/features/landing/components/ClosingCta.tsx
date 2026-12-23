import React from 'react';
import { RiCheckDoubleLine } from '@remixicon/react';
import { ButtonLink, NotificationCard } from '@/components/ui';

export const ClosingCta: React.FC = () => (
  <section aria-labelledby="cta-heading" className="border-t border-line bg-surface">
    <div className="mx-auto grid max-w-page items-center gap-12 px-4 py-20 sm:px-6 sm:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-20">
      <div>
        <h2
          id="cta-heading"
          className="font-display text-4xl font-normal tracking-[-0.01em] text-ink sm:text-5xl lg:text-6xl"
        >
          Create an app and send your first push
        </h2>
        <p className="mt-4 max-w-prose text-base text-ink-soft">
          Your keys are ready as soon as the app exists. The hosted tier is free for students,
          personal projects and small applications.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink to="/signup" size="lg">
            Create free account
          </ButtonLink>
          <ButtonLink to="/docs" size="lg" variant="secondary">
            Read the docs
          </ButtonLink>
        </div>
      </div>
      <div aria-hidden className="w-full max-w-sm lg:justify-self-end">
        <NotificationCard
          appName="Your app"
          title="It works"
          body="This one came from your server."
          icon="solar:confetti-minimalistic-bold"
          trailing={<RiCheckDoubleLine size={18} className="text-ok" />}
        />
      </div>
    </div>
  </section>
);
