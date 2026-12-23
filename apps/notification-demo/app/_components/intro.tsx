/** Page headline. Static, rendered on the server side. */
export function Intro() {
  return (
    <section
      aria-labelledby="page-title"
      className="grid gap-6 pb-12 pt-12 sm:pb-14 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,23rem)] lg:gap-12"
    >
      <div className="min-w-0">
        <h1
          id="page-title"
          className="reveal font-display text-[2.625rem] font-normal leading-[1.04] !tracking-[0.012em] text-ink sm:text-5xl lg:text-[4.25rem]"
          style={{ '--i': 0 } as React.CSSProperties}
        >
          Send a push to this browser and watch it land.
        </h1>
        <p
          className="reveal mt-5 max-w-2xl text-base text-ink-soft sm:text-lg"
          style={{ '--i': 1 } as React.CSSProperties}
        >
          This page is a working Vibe Message integration. Bring the keys of one of your apps,
          register this browser under a user id, then send it a notification with the server SDK.
          Each step shows the SDK call it makes.
        </p>
      </div>
      <div aria-hidden className="hidden items-end justify-center gap-1 pb-1 lg:flex">
        <span className="-rotate-3 font-hand text-2xl font-semibold text-signal-ink">
          it lands here
        </span>
        <svg width="40" height="46" viewBox="0 0 40 46" fill="none" className="text-signal-ink">
          <path
            d="M4 6c14-2 26 6 27 20 .3 4.5-.5 9-2 13"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="m22 34 7 7 5-9"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </section>
  );
}
