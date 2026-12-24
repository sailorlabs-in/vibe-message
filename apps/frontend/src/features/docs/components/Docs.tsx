import React, { useEffect, useMemo, useRef } from 'react';
import { Button, buttonClass } from '@/components/ui';
import { DOC_HEADING_IDS, DOC_SECTIONS, SECTION_OF } from '@/features/docs/docsNav';
import { useScrollSpy } from '@/features/docs/hooks/useScrollSpy';
import { DocsContext } from './DocsContext';
import { DocsSidebar } from './DocsSidebar';
import { MobileContents } from './MobileContents';
import { OnThisPage } from './OnThisPage';
import { CronJobs, Limits, Members } from './sections/Account';
import { ClientSdk } from './sections/ClientSdk';
import { Configuration } from './sections/Configuration';
import { Dashboard } from './sections/Dashboard';
import { Delivery } from './sections/Delivery';
import { Encryption } from './sections/Encryption';
import { Inbox, Widgets } from './sections/Engagement';
import { Errors } from './sections/Errors';
import { Frameworks } from './sections/Frameworks';
import { Introduction } from './sections/Introduction';
import { DeliveryOptions, RichNotifications } from './sections/Messaging';
import { Payload } from './sections/Payload';
import { QuickStart } from './sections/QuickStart';
import { RestApi } from './sections/RestApi';
import { SdkPackage } from './sections/SdkPackage';
import { Drip, Scheduling } from './sections/Scheduling';
import { SelfHosting } from './sections/SelfHosting';
import { ServerSdk } from './sections/ServerSdk';
import { ServiceWorker } from './sections/ServiceWorker';
import { Subscriptions } from './sections/Subscriptions';
import { Targeting } from './sections/Targeting';
import { Cli, ReactBindings, Upgrading } from './sections/Tooling';
import { Troubleshooting } from './sections/Troubleshooting';

const NPM_URL = 'https://www.npmjs.com/package/vibe-message';
const DEMO_URL = 'https://vibemessage.sailorlabs.in/demo-app';

/** Developer documentation: one long page with a section nav, scrollspy and deep links. */
export const Docs: React.FC = () => {
  const content = useRef<HTMLDivElement>(null);
  const { active, goTo } = useScrollSpy(DOC_HEADING_IDS, content);
  const activeSection = SECTION_OF[active] ?? DOC_SECTIONS[0].id;
  const nav = useMemo(() => ({ active, activeSection, goTo }), [active, activeSection, goTo]);

  useEffect(() => {
    const previous = document.title;
    document.title = 'Documentation | Vibe Message';
    return () => {
      document.title = previous;
    };
  }, []);

  // `/docs#some-id`: jump there once the page has laid out (fonts can shift it on first paint).
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id || !document.getElementById(id)) {
      return;
    }
    const frame = window.requestAnimationFrame(() =>
      document.getElementById(id)?.scrollIntoView({ block: 'start' })
    );
    return () => window.cancelAnimationFrame(frame);
  }, []);

  return (
    <DocsContext.Provider value={nav}>
      <div className="mx-auto max-w-page px-4 pb-10 pt-12 sm:px-6 sm:pt-16">
        <h1 className="font-display text-4xl font-normal !tracking-[0.01em] text-ink sm:text-5xl">
          Documentation
        </h1>
        <p className="mt-3 max-w-prose text-base text-ink-soft sm:text-lg">
          How to send web push with Vibe Message: the SDK for your site and your server, the service
          worker, the REST API, and running the platform yourself.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button variant="ink" onClick={() => goTo('quick-start')}>
            Go to the quick start
          </Button>
          <a href={NPM_URL} target="_blank" rel="noreferrer" className={buttonClass('secondary')}>
            View on npm
          </a>
          <a href={DEMO_URL} target="_blank" rel="noreferrer" className={buttonClass('ghost')}>
            Try the live demo
          </a>
        </div>
      </div>

      <MobileContents />

      <div className="mx-auto max-w-page px-4 sm:px-6 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12 xl:grid-cols-[13rem_minmax(0,1fr)_11rem]">
        <aside className="hidden lg:block">
          <DocsSidebar />
        </aside>

        <div ref={content} className="min-w-0 max-w-prose pb-28 pt-8 lg:pt-2">
          <Introduction />
          <QuickStart />
          <SdkPackage />
          <ServiceWorker />
          <ClientSdk />
          <ServerSdk />
          <Payload />
          <Frameworks />
          <Subscriptions />
          <Targeting />
          <RichNotifications />
          <DeliveryOptions />
          <Inbox />
          <Widgets />
          <ReactBindings />
          <Cli />
          <Upgrading />
          <Delivery />
          <Scheduling />
          <Drip />
          <Encryption />
          <Dashboard />
          <Members />
          <CronJobs />
          <Limits />
          <SelfHosting />
          <Configuration />
          <RestApi />
          <Errors />
          <Troubleshooting />
        </div>

        <aside className="hidden xl:block">
          <OnThisPage />
        </aside>
      </div>
    </DocsContext.Provider>
  );
};
