import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { RiAddLine } from '@remixicon/react';
import { EASE, gsap, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';
import { MaskedHeading } from './MaskedHeading';

const FAQ: Array<{ q: string; a: React.ReactNode }> = [
  {
    q: 'How is this different from Firebase Cloud Messaging?',
    a: 'Vibe Message speaks the standard Web Push protocol with VAPID keys, so there is no Google SDK in your page and no Firebase project to set up. You can use the hosted service or run the whole platform yourself.',
  },
  {
    q: 'Which browsers can receive notifications?',
    a: 'Chrome and Edge 50+, Firefox 44+, Opera 37+ and Safari 16+ on macOS 13+. On iPhone and iPad, iOS 16.4+ supports web push for sites added to the Home Screen.',
  },
  {
    q: 'What is the free hosted tier for?',
    a: (
      <>
        Students, personal projects, testing and small applications. New accounts are approved by an
        admin, start with up to 5 apps and 10 cron jobs, and are rate limited. Larger production
        workloads should self-host. The details are in the{' '}
        <Link to="/terms-of-service" className="font-semibold text-primary hover:underline">
          terms of service
        </Link>
        .
      </>
    ),
  },
  {
    q: 'Where do the public key and the secret key go?',
    a: 'The public key goes in the browser with initNotificationClient. The secret key belongs on your server with initServerClient and should never reach the browser: anyone holding it can send to your users.',
  },
  {
    q: 'What happens when someone blocks notifications or clears their browser?',
    a: 'Their subscription expires. The next send gets a 410 from the push service, the device is marked inactive and it stops receiving sends. If they allow notifications again, registerDevice signs the browser up again.',
  },
  {
    q: 'Do I need my own VAPID keys?',
    a: 'Not on the hosted service. When you self-host, set them in the environment. If you leave them empty, a pair is generated on first boot and kept in Redis.',
  },
];

export const Faq: React.FC = () => (
  <section aria-labelledby="faq-heading" className="border-t border-line">
    <div className="mx-auto grid max-w-page gap-10 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:gap-20">
      <div>
        <MaskedHeading
          id="faq-heading"
          className="font-display text-4xl font-normal !tracking-[0.01em] text-ink sm:text-5xl"
        >
          Questions
        </MaskedHeading>
        <p data-reveal className="mt-4 text-base text-ink-soft">
          Something missing? Write to{' '}
          <a
            href="mailto:service@sailorlabs.in"
            className="font-semibold text-primary hover:underline"
          >
            service@sailorlabs.in
          </a>
          .
        </p>
      </div>
      <div className="divide-y divide-line border-y border-line">
        {FAQ.map((item) => (
          <FaqItem key={item.q} question={item.q} answer={item.a} />
        ))}
      </div>
    </div>
  </section>
);

/**
 * One question. The answer's height eases open and shut (GSAP animates to and from
 * `auto`, starting from wherever it is, so quick repeat clicks reverse smoothly), while
 * the text fades and rises in. A closed answer is `visibility: hidden`, so it is out of
 * the tab order and the accessibility tree. Reduced motion: it switches instantly.
 */
const FaqItem: React.FC<{ question: string; answer: React.ReactNode }> = ({ question, answer }) => {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const id = useId();

  useLayoutEffect(() => {
    const el = panel.current;
    const content = body.current;
    if (!el || !content) {
      return;
    }
    if (first.current || motion.reduced()) {
      first.current = false;
      gsap.set(el, { height: open ? 'auto' : 0 });
      gsap.set(content, { autoAlpha: open ? 1 : 0, y: 0 });
      return;
    }
    gsap.killTweensOf([el, content]);
    if (open) {
      gsap.to(el, { height: 'auto', duration: 0.42, ease: EASE.out });
      gsap.fromTo(
        content,
        { autoAlpha: 0, y: 6 },
        { autoAlpha: 1, y: 0, duration: 0.34, delay: 0.06, ease: EASE.out, clearProps: 'transform' }
      );
    } else {
      gsap.to(content, { autoAlpha: 0, y: -4, duration: 0.18, ease: EASE.in });
      gsap.to(el, { height: 0, duration: 0.32, ease: 'power3.inOut' });
    }
  }, [open]);

  return (
    <div data-reveal>
      <h3>
        <button
          type="button"
          id={`${id}-q`}
          aria-expanded={open}
          aria-controls={`${id}-a`}
          onClick={() => setOpen((o) => !o)}
          className="group flex w-full items-start justify-between gap-4 py-5 text-left text-base font-semibold text-ink transition-colors hover:text-primary"
        >
          <span>{question}</span>
          <RiAddLine
            size={20}
            aria-hidden
            className={cn(
              'mt-0.5 shrink-0 text-ink-muted transition-transform duration-300 ease-out group-hover:text-primary',
              open && 'rotate-45'
            )}
          />
        </button>
      </h3>
      <div
        ref={panel}
        id={`${id}-a`}
        role="region"
        aria-labelledby={`${id}-q`}
        className="h-0 overflow-hidden"
      >
        <div ref={body} className="invisible max-w-prose pb-6 text-sm text-ink-soft">
          {answer}
        </div>
      </div>
    </div>
  );
};
