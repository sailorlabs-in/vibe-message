import type { CodeSample } from '@/components/ui';

/** Code samples used in more than one section. */

export const INSTALL_SAMPLES: CodeSample[] = [
  { label: 'npm', language: 'bash', code: 'npm install vibe-message' },
  { label: 'yarn', language: 'bash', code: 'yarn add vibe-message' },
  { label: 'pnpm', language: 'bash', code: 'pnpm add vibe-message' },
];

export const INIT_SAMPLES: CodeSample[] = [
  { label: 'npm', language: 'bash', code: 'npx vibe-message init' },
  { label: 'yarn', language: 'bash', code: 'yarn vibe-message init' },
  { label: 'pnpm', language: 'bash', code: 'pnpm exec vibe-message init' },
];
