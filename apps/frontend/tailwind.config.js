/**
 * "Dispatch" design tokens. Every colour is a CSS variable (an RGB triplet) set in
 * src/styles/index.css for light, dark and self-hosted themes. See DESIGN.md.
 *
 * @type {import('tailwindcss').Config}
 */
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        canvas: token('canvas'), // page background
        surface: token('surface'), // panels, tables, inputs
        raised: token('raised'), // hover rows, subtle fills, code blocks
        line: token('line'), // borders and dividers
        'line-strong': token('line-strong'),
        ink: {
          DEFAULT: token('ink'), // primary text
          soft: token('ink-soft'), // secondary text
          muted: token('ink-muted'), // hints, placeholders, meta
        },
        primary: {
          DEFAULT: token('primary'), // interactive: links, primary buttons, focus
          hover: token('primary-hover'),
          soft: token('primary-soft'), // tinted fills behind primary content
          fg: token('primary-fg'), // text on primary
        },
        signal: {
          DEFAULT: token('signal'), // amber: in-flight, pending, unread, the hero moment
          soft: token('signal-soft'),
          ink: token('signal-ink'), // readable amber text
        },
        ok: { DEFAULT: token('ok'), soft: token('ok-soft') }, // delivered / sent / active
        bad: { DEFAULT: token('bad'), soft: token('bad-soft') }, // failed / banned / destructive
        rail: {
          DEFAULT: token('rail'), // app sidebar background (ink navy in both modes)
          fg: token('rail-fg'),
          muted: token('rail-muted'),
          hover: token('rail-hover'),
          line: token('rail-line'),
        },
      },
      fontFamily: {
        sans: ['Geist', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        // Landing and legal headlines only.
        display: ['"Instrument Serif"', 'Georgia', 'Times New Roman', 'serif'],
        // Handwritten margin notes on the landing page only (2–4 per page, small).
        hand: ['Caveat', '"Segoe Print"', 'cursive'],
        mono: ['"Geist Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      fontSize: {
        // Major-third scale. [size, { lineHeight, letterSpacing }]
        '2xs': ['0.75rem', { lineHeight: '1rem' }], // 12
        xs: ['0.8125rem', { lineHeight: '1.125rem' }], // 13
        sm: ['0.875rem', { lineHeight: '1.375rem' }], // 14
        base: ['1rem', { lineHeight: '1.625rem' }], // 16
        lg: ['1.25rem', { lineHeight: '1.75rem', letterSpacing: '-0.01em' }], // 20
        xl: ['1.5625rem', { lineHeight: '2rem', letterSpacing: '-0.015em' }], // 25
        '2xl': ['1.9375rem', { lineHeight: '2.375rem', letterSpacing: '-0.02em' }], // 31
        '3xl': ['2.4375rem', { lineHeight: '2.75rem', letterSpacing: '-0.025em' }], // 39
        '4xl': ['3.0625rem', { lineHeight: '3.25rem', letterSpacing: '-0.03em' }], // 49
        '5xl': ['3.8125rem', { lineHeight: '3.875rem', letterSpacing: '-0.035em' }], // 61
        '6xl': ['4.75rem', { lineHeight: '4.625rem', letterSpacing: '-0.04em' }], // 76
      },
      borderRadius: {
        // Radius encodes hierarchy: controls are tight, panels softer, status pills round.
        control: '6px',
        panel: '10px',
        device: '22px',
      },
      boxShadow: {
        pop: '0 12px 32px -12px rgb(var(--c-shadow) / 0.28), 0 2px 6px -2px rgb(var(--c-shadow) / 0.12)',
        notif:
          '0 18px 40px -18px rgb(var(--c-shadow) / 0.45), 0 1px 0 rgb(255 255 255 / 0.06) inset',
      },
      maxWidth: {
        page: '76rem',
        prose: '42rem',
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
