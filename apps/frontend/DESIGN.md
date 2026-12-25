# Vibe Message frontend design: "Dispatch"

The product sends web push notifications. **The notification itself is the hero object.** Wherever a payload is shown (landing, composer, history, payload preview, docs), render it with `<NotificationCard>` so it always looks like what the end user will see.

Audience: developers (indie, students, small teams) integrating push into their sites, and operators running a self-hosted install. Tone: plain, precise, a bit warm. Never salesy.

## Tokens (Tailwind classes; values live in `src/styles/index.css`)

| Token                                                                                                        | Use                                                                                        |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `bg-canvas`                                                                                                  | page background (fog `#F4F5F1` / deep navy in dark)                                        |
| `bg-surface`                                                                                                 | panels, tables, inputs, modals                                                             |
| `bg-raised`                                                                                                  | hover rows, subtle fills, inline code                                                      |
| `border-line`, `border-line-strong`                                                                          | dividers / control borders                                                                 |
| `text-ink`, `text-ink-soft`, `text-ink-muted`                                                                | primary / secondary / hint text                                                            |
| `bg-primary`, `text-primary`, `bg-primary-soft`, `text-primary-fg`                                           | cobalt `#2F54EB`: links, primary actions, focus. Teal on self-hosted installs (automatic). |
| `bg-signal`, `bg-signal-soft`, `text-signal-ink`                                                             | amber `#FFB020`: in flight, pending, scheduled, unread. Also the landing hero moment.      |
| `ok` / `ok-soft`                                                                                             | delivered, sent, active, approved                                                          |
| `bad` / `bad-soft`                                                                                           | failed, banned, destructive                                                                |
| `bg-rail`, `text-rail-fg`, `text-rail-muted`, `bg-rail-hover`, `border-rail-line`                            | the ink-navy app sidebar and dark feature panels                                           |
| `rounded-control` (6px), `rounded-panel` (10px), `rounded-device` (22px), `rounded-full` (status pills only) | radius encodes hierarchy                                                                   |
| `shadow-pop` (menus, modals, toasts), `shadow-notif` (notification cards)                                    | the only shadows                                                                           |
| `max-w-page` (76rem), `max-w-prose` (42rem)                                                                  | content widths                                                                             |

**Emails** (worker `assets/templates`) mirror the light tokens as hex in `apps/worker-service/src/app/email/constants/mail-theme.constants.ts`, cobalt for cloud and teal for self-hosted. Change both places together. The logo bubble uses its own `--c-brand` variable (a deeper shade of the primary: `#1F3DB0` cloud, `#0B685D` self-hosted), never `--c-primary`. The email logo is `apps/worker-service/src/assets/email/logo.png` / `logo-self-hosted.png`, rendered from `public/logo.svg` (email clients don't show SVG) and attached to each mail inline (`cid:`), so it needs no hosting.

Never hard-code hex colours in features. Exceptions: `CodeBlock` (always dark), the landing hero's device frames. Never use the old `theme-*` classes. They are gone.

Status colour is semantic only: amber = waiting/in flight, green = done, red = failed. Never use them as decoration.

## Type

- **Geist** (`font-sans`): the whole UI and body text.
- **Instrument Serif** (`font-display`, weight 400 only): large headlines on the landing and legal pages. Never in the app screens, never for body text, never italicised for emphasis.
- **Geist Mono** (`font-mono`): only real code, keys, ids, cron expressions and endpoints.
- **Caveat** (`font-hand`, weight 500–600): a subtle handwritten accent for short margin notes on the landing page only (e.g. "free while you build", "your servers, your data"), at most 2–4 per page, `text-xl`–`text-2xl`, in `text-ink-soft` or `text-signal-ink`, often paired with a small hand-drawn SVG arrow. Never for headings, buttons, body copy or anything in the app.

One family per style: every serif is Instrument Serif, every sans is Geist, every script is Caveat. Do not introduce another font of a style already in use.

- Scale: `text-2xs` 12, `xs` 13, `sm` 14, `base` 16, `lg` 20, `xl` 25, `2xl` 31, `3xl` 39, `4xl` 49, `5xl` 61, `6xl` 76.
- App page titles: `text-2xl sm:text-3xl font-extrabold` (Geist). Marketing headlines: `font-display font-normal tracking-[-0.01em]`, one step larger than a sans would be (`text-4xl sm:text-5xl` for sections, up to `lg:text-[5.25rem]` for the hero).
- Body text `text-sm`/`text-base` in `text-ink-soft`. Keep lines under ~75 characters (`max-w-prose`).
- Numbers in tables and stats: add `tabular`.

**Forbidden typographic tells:** ALL-CAPS tracked eyebrow labels above headings; colouring/italicising one word in a headline; `A · B · C` meta strings; `→` appended to buttons/links; monospace for non-code labels; gradient text.

## Layout

- **Marketing** (`MarketingLayout`): a floating pill header (sticky, 4rem tall in total, so sticky asides use `top-16`); below `lg` its menu opens as a rounded card under the pill. Content is left-aligned, asymmetric, `max-w-page` with `px-4 sm:px-6`. Sections separated by generous space (`py-20 sm:py-28`) and occasional full-bleed `bg-rail` bands, not by stacks of identical cards.
- **App** (`AppLayout`): ink rail on the left, content `max-w-page`. Every screen starts with `<PageHeader title description actions />`. Data goes in `<Table>` inside a `<Panel>`, or in divided lists. Do not render collections as grids of identical cards (the app list can use a list/table too). Group settings into `<Panel>` + `<PanelHeader>` sections.
- **Auth** (`AuthLayout`): form column on the left (`max-w-sm`), ink panel on the right. Auth screens render only the form content (title, fields, links). The layout provides the logo and the panel.
- Responsive down to 360px. Tables scroll horizontally; hide low-value columns with `hidden md:table-cell`.

## Components (`@/components/ui`): use these, do not re-create them

`Button` (`variant`: primary | ink | secondary | ghost | danger; `size`: sm | md | lg; `loading`; `icon`), `ButtonLink`, `IconButton` (requires `label`), `Field` (render-prop: `<Field label error hint>{(p) => <Input {...p} />}</Field>`), `Input`, `Textarea`, `Select`, `Checkbox`, `Switch`, `Badge` (`tone`, `dot`, `live`), `StatusBadge` (maps backend status strings), `Panel`, `PanelHeader`, `PanelBody`, `PageHeader`, `DescriptionList`, `Modal` (`open onClose title description footer size dismissible`), `ConfirmDialog` (`open onClose onConfirm loading title description confirmLabel variant`), `Tabs` (GSAP indicator), `Segmented`, `Menu` (portalled dropdown; `trigger` render-prop gets `ref`), `Table`/`THead`/`TBody`/`TR`/`TH`/`TD`, `EmptyState`, `Skeleton`, `SkeletonRows`, `Callout`, `Avatar`, `Kbd`, `CopyButton`, `CopyField` (`secret` masks + reveal), `CodeBlock` (`samples` array => tabs; set each sample's `language` (ts, tsx, js, json, bash, py, env, yaml, html, http, nginx, docker, cron) for syntax colours), `NotificationCard` (`variant` desktop | mobile), `CountUp`, `Spinner`, `LoadingBlock` (renders `DispatchLoader`), `DispatchLoader`, `RouteTransition`, `useStaggerIn`.

Icons: `@remixicon/react` (`Ri*Line`, size 16–20). Notification icons chosen by users stay Solar via `renderSolarOrCustom` / `SOLAR_PRESETS` in `@/utils/solarIcons`.

Toasts: `react-hot-toast` (`toast.success`, `toast.error`). Already styled globally in `main.tsx`. Pushes that arrive while the page is open use the `vibe-message` SDK's own toast; every SDK widget (`vm-` classes) takes the tokens through the overrides at the end of `styles/index.css`.

## Motion (GSAP)

The product owner wants a lively, animated product. Motion is a feature here, but it must stay smooth, purposeful and interruptible.

Import only from `@/lib/gsap` (`gsap`, `ScrollTrigger`, `MotionPathPlugin`, `useGSAP`, `DUR`, `EASE`, `MQ`, `motion`). Do not use the `motion` npm package or CSS keyframe libraries.

Built in (you get these for free, do not re-implement):

- `RouteTransition` (in both layouts): every screen's direct children rise in with a stagger on route change.
- `TBody`: rows stagger in the first time data arrives.
- `Modal`, `Menu`, `Tabs`, mobile drawers, `CopyButton`, `CountUp`.
- `usePresence(open)` (`@/lib/presence`): keeps an overlay mounted until its exit animation calls `unmount()`. Use it for anything that should animate out (the pill menu and the app drawer do).
- `LoadingBlock` / `DispatchLoader`: the live loading scene. Use it for every region or route loading state (`size="sm"` inside panels, `md` default, `lg` full screen). Use `SkeletonRows` only where the layout shape matters (tables refreshing in place). Use `<Spinner>` only inside buttons.
- `useStaggerIn(ref, selector, ready)`: stagger any list or grid in once data is ready.

Add on top, where it helps understanding:

1. Answer every action: a created row highlights, a deleted row collapses out, a toggled status badge pops, a saved form's button confirms, a sent push lifts away.
2. Numbers that matter count up (`CountUp`); progress and usage meters fill from 0 on first view.
3. Content swaps (filters, tabs, step changes) crossfade or slide 8–16 px; never jump.
4. The landing page may use ScrollTrigger scenes, scrubbed timelines, masked headline reveals and magnetic CTAs.
5. Always animate inside `useGSAP(() => {...}, { scope: ref, dependencies })`; use `contextSafe` for handlers. Transforms and opacity only. Wrap moving layers in a clip box so nothing ever widens the page (no horizontal scrollbar at any width, at any moment of an animation).
6. Reduced motion: `if (motion.reduced()) { /* final state */ return; }` or `gsap.matchMedia()` with `MQ.motionOk`. Durations 140–600 ms in the app (`DUR`), exits faster than entrances; longer stories only on the landing page.

## Writing

- Sentence case everywhere. Active verbs. A button names exactly what happens: "Create app", "Send notification", "Rotate secret", "Delete app". The toast repeats it: "App created", "Notification sent".
- Name things the way users think: "devices" (not tokens), "subscribers" only where the UI already uses it, "notifications", "cron jobs", "apps".
- Errors say what went wrong and how to fix it, with no apologies: show `error.response.data.message` from the API when present.
- Empty states invite the next action ("No apps yet. Create one to get your keys.").

## Rules for feature work

- Keep the data layer: Redux slices (`@/store/slices/*`), `@/utils/ApiRequest`, `@/utils/api`, `@/utils/crypto`, `@/utils/systemService`, `features/cron-jobs/utils/*`, contexts and `NotificationContext` logic. Rebuild only the UI. Every feature the old screen had must still exist: same API calls, permissions, validation and edge cases.
- Branch on `error.response.data.errorCode`, never on message text.
- Imports: `./x` in the same folder, `@/...` otherwise. No `../../`.
- No `any` where a type is easy; no unused vars; run prettier on what you touch.
