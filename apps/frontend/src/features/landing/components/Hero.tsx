import React, { useRef } from 'react';
import { ButtonLink, CopyButton } from '@/components/ui';
import { gsap, motion, useGSAP } from '@/lib/gsap';
import { DispatchScene } from './DispatchScene';
import { HandNote } from './HandNote';
import { Magnetic } from './Magnetic';
import { MaskedHeading } from './MaskedHeading';

const INSTALL = 'npm install vibe-message';

/** When the dispatch scene starts typing, after the headline and copy have landed. */
const SCENE_START = 1.25;

export const Hero: React.FC = () => {
  const root = useRef<HTMLElement>(null);

  // Load intro: the headline rises line by line out of its word masks, then the copy,
  // CTAs and install line cascade in, and the scene panel settles as it starts typing.
  useGSAP(
    () => {
      if (motion.reduced()) {
        return;
      }
      const q = gsap.utils.selector(root);
      const words = q('h1 [data-word]');
      // One read of layout to group the words into rendered lines.
      const tops = words.map((w) => (w.parentElement as HTMLElement).offsetTop);
      const lineTops = Array.from(new Set(tops));
      const lineOf = tops.map((t) => lineTops.indexOf(t));
      const firstInLine = lineOf.map((l) => lineOf.indexOf(l));

      const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
      tl.fromTo(
        words,
        { yPercent: 115 },
        {
          yPercent: 0,
          duration: 1,
          stagger: (i: number) => lineOf[i] * 0.12 + (i - firstInLine[i]) * 0.035,
        },
        0.05
      )
        .fromTo(
          q('[data-intro]'),
          { opacity: 0, y: 18 },
          { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.09 },
          0.45
        )
        .fromTo(
          q('[data-intro-scene]'),
          { opacity: 0, y: 28 },
          { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out' },
          0.55
        )
        .fromTo(
          q('[data-hand-arrow]'),
          {
            strokeDasharray: (_: number, el: SVGPathElement) => el.getTotalLength(),
            strokeDashoffset: (_: number, el: SVGPathElement) => el.getTotalLength(),
          },
          { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut' },
          1.2
        );
    },
    { scope: root }
  );

  return (
    <section ref={root} aria-labelledby="hero-heading" className="overflow-x-clip">
      <div className="mx-auto grid max-w-page items-center gap-14 px-4 pb-20 pt-10 sm:px-6 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-12 lg:pb-28 lg:pt-20">
        <div className="max-w-xl">
          <MaskedHeading
            as="h1"
            id="hero-heading"
            reveal={false}
            className="font-display text-[2.875rem] font-normal leading-[1.04] tracking-[-0.015em] text-ink sm:text-6xl lg:text-[5.25rem]"
          >
            Send web push from your server in one call.
          </MaskedHeading>
          <p data-intro className="mt-6 max-w-prose text-base text-ink-soft sm:text-lg">
            Add the SDK to your site, register each browser against your own user ids, then call{' '}
            <code className="rounded bg-raised px-1.5 py-0.5 font-mono text-[0.85em] text-ink">
              server.notification()
            </code>{' '}
            from your backend. Vibe Message signs it with VAPID, queues it, delivers it and tells
            you which devices got it.
          </p>
          <div data-intro className="mt-8 flex flex-wrap gap-3">
            <Magnetic>
              <ButtonLink to="/signup" size="lg">
                Create free account
              </ButtonLink>
            </Magnetic>
            <Magnetic>
              <ButtonLink to="/docs" size="lg" variant="secondary">
                Read the docs
              </ButtonLink>
            </Magnetic>
          </div>
          <div data-intro className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1">
            <div className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-control border border-line bg-surface pl-3 pr-1 font-mono text-xs text-ink">
              <span className="select-none text-ink-muted" aria-hidden>
                $
              </span>
              <span>{INSTALL}</span>
              <CopyButton value={INSTALL} label="Copy install command" />
            </div>
            <HandNote tone="signal" size="md" className="hidden sm:inline-flex">
              free while you build
            </HandNote>
          </div>
          <p data-intro className="mt-3 text-sm text-ink-muted">
            Free hosted tier. Self-host with Docker.
          </p>
        </div>

        <figure data-intro-scene className="m-0 min-w-0">
          <DispatchScene startDelay={SCENE_START} />
          <figcaption className="sr-only">
            A server call sends a notification. Vibe Message queues it and delivers it to the same
            user&apos;s laptop and phone, and both devices report it as delivered.
          </figcaption>
        </figure>
      </div>
    </section>
  );
};
