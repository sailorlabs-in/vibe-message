import { Intro } from './_components/intro';
import { PushDemo } from './_components/push-demo';
import { SiteFooter } from './_components/site-footer';
import { SiteHeader } from './_components/site-header';

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-page px-4 sm:px-6">
        <Intro />
        <PushDemo />
      </main>
      <SiteFooter />
    </>
  );
}
