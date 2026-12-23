import React from 'react';
import { Link } from 'react-router-dom';
import { RiAddLine } from '@remixicon/react';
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
          <details key={item.q} data-reveal className="group">
            <summary className="flex cursor-pointer list-none items-start justify-between gap-4 py-5 text-base font-semibold text-ink hover:text-primary [&::-webkit-details-marker]:hidden">
              <span>{item.q}</span>
              <RiAddLine
                size={20}
                aria-hidden
                className="mt-0.5 shrink-0 text-ink-muted transition-transform duration-200 group-open:rotate-45"
              />
            </summary>
            <div className="max-w-prose pb-6 text-sm text-ink-soft">{item.a}</div>
          </details>
        ))}
      </div>
    </div>
  </section>
);
