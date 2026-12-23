import React, { useEffect, useRef } from 'react';
import { useLandingReveal } from '@/features/landing/hooks/useLandingReveal';
import { ClosingCta } from './ClosingCta';
import { DeliveryReceipts } from './DeliveryReceipts';
import { Faq } from './Faq';
import { Hero } from './Hero';
import { HowItWorks } from './HowItWorks';
import { ScrollProgress } from './ScrollProgress';
import { SelfHost } from './SelfHost';
import { WhatYouCanSend } from './WhatYouCanSend';

const TITLE = 'Vibe Message: web push notifications for developers';
const DESCRIPTION =
  'Open-standard web push for websites. Register browsers for your own user ids and send from your server with one call. Free hosted tier, or self-host with Docker.';

/**
 * Public landing page. MarketingLayout renders the header and footer around it;
 * pages/LandingPage redirects self-hosted installs before this renders.
 */
export const Landing: React.FC = () => {
  const sections = useRef<HTMLDivElement>(null);
  useLandingReveal(sections);

  useEffect(() => {
    document.title = TITLE;
    document.querySelector('meta[name="description"]')?.setAttribute('content', DESCRIPTION);
  }, []);

  return (
    <>
      <ScrollProgress />
      <Hero />
      {/* Everything below the hero gets the scroll entrances; the hero has its own intro. */}
      <div ref={sections}>
        <HowItWorks />
        <WhatYouCanSend />
        <DeliveryReceipts />
        <SelfHost />
        <Faq />
        <ClosingCta />
      </div>
    </>
  );
};
