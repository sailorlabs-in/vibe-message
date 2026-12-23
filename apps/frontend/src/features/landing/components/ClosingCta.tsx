import React, { useRef } from 'react';
import { RiCheckDoubleLine } from '@remixicon/react';
import { ButtonLink, NotificationCard } from '@/components/ui';
import { gsap, motion, useGSAP } from '@/lib/gsap';
import { Magnetic } from './Magnetic';
import { MaskedHeading } from './MaskedHeading';

/**
 * Back to front. Each card's resting place is set by its slot (static classes), and the
 * card inside flies in from its own offset, so the settled stack needs no JavaScript.
 */
const STACK = [
  {
    slot: 'translate-y-8 scale-[0.9] opacity-60',
    from: { x: 90, y: 120, rotation: 14 },
    card: {
      appName: 'Northwind CI',
      title: 'Deploy finished',
      body: 'main is live in 48 seconds.',
      icon: 'solar:rocket-2-bold',
      time: '2m ago',
    },
  },
  {
    slot: 'translate-y-4 scale-[0.95] opacity-80',
    from: { x: -80, y: 140, rotation: -12 },
    card: {
      appName: 'Northwind Shop',
      title: 'Order #4821 shipped',
      body: 'Arrives Thursday by 6 pm.',
      icon: 'solar:box-bold',
      time: '1m ago',
    },
  },
  {
    slot: '',
    from: { x: 40, y: 170, rotation: 6 },
    card: {
      appName: 'Your app',
      title: 'It works',
      body: 'This one came from your server.',
      icon: 'solar:confetti-minimalistic-bold',
      time: 'now',
    },
  },
];

export const ClosingCta: React.FC = () => {
  const stack = useRef<HTMLDivElement>(null);

  // A small burst: the three cards fly up from below and settle into a notification stack.
  useGSAP(
    () => {
      if (motion.reduced()) {
        return;
      }
      const q = gsap.utils.selector(stack);
      const cards = q('[data-fly]');
      cards.forEach((c, i) => gsap.set(c, { ...STACK[i].from, opacity: 0 }));
      gsap.set(q('[data-final-tick]'), { scale: 0, opacity: 0 });
      gsap
        .timeline({
          scrollTrigger: {
            trigger: stack.current,
            start: 'top 85%',
            toggleActions: 'play play none none',
          },
        })
        .to(cards, {
          x: 0,
          y: 0,
          rotation: 0,
          opacity: 1,
          duration: 0.9,
          ease: 'back.out(1.3)',
          stagger: 0.14,
        })
        .to(
          q('[data-final-tick]'),
          { scale: 1, opacity: 1, duration: 0.3, ease: 'back.out(2.6)' },
          '-=0.2'
        );
    },
    { scope: stack }
  );

  return (
    <section
      aria-labelledby="cta-heading"
      className="overflow-x-clip border-t border-line bg-surface"
    >
      <div className="mx-auto grid max-w-page items-center gap-12 px-4 py-20 sm:px-6 sm:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-20">
        <div>
          <MaskedHeading
            id="cta-heading"
            className="font-display text-4xl font-normal !tracking-[0.01em] text-ink sm:text-5xl lg:text-6xl"
          >
            Create an app and send your first push
          </MaskedHeading>
          <p data-reveal className="mt-4 max-w-prose text-base text-ink-soft">
            Your keys are ready as soon as the app exists. The hosted tier is free for students,
            personal projects and small applications.
          </p>
          <div data-reveal className="mt-8 flex flex-wrap gap-3">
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
        </div>
        <div ref={stack} aria-hidden className="relative w-full max-w-sm pb-8 lg:justify-self-end">
          {STACK.map((s, i) => (
            <div
              key={s.card.title}
              className={
                i === STACK.length - 1
                  ? 'relative'
                  : `absolute inset-x-0 top-0 origin-bottom ${s.slot}`
              }
            >
              <div data-fly>
                <NotificationCard
                  {...s.card}
                  trailing={
                    i === STACK.length - 1 ? (
                      <span data-final-tick className="inline-flex">
                        <RiCheckDoubleLine size={18} className="text-ok" />
                      </span>
                    ) : undefined
                  }
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
