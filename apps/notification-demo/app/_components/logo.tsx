import { cn } from '@/app/_lib/cn';

/**
 * The Vibe Message mark (same drawing as apps/frontend/public/logo.svg). Colours come from
 * the theme tokens so it follows light and dark mode.
 */
export function LogoMark({ size = 30, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden
      className={cn('shrink-0', className)}
    >
      <path
        d="M5.2 11.2a7.4 7.4 0 0 0 0 8.6"
        fill="none"
        strokeWidth="1.9"
        strokeLinecap="round"
        className="stroke-ok"
      />
      <path
        d="M2.2 8.9a11.4 11.4 0 0 0 0 13.2"
        fill="none"
        strokeWidth="1.9"
        strokeLinecap="round"
        className="stroke-ok/55"
      />
      <path
        d="M14 6.5h9a6 6 0 0 1 6 6v4.6a6 6 0 0 1-6 6h-7.3l-4.5 4.1c-.55.5-1.4.1-1.4-.64V22.7A6 6 0 0 1 8 17.1v-4.6a6 6 0 0 1 6-6Z"
        className="fill-[#1F3DB0] dark:fill-[#2B4ACC]"
      />
      <path d="M24.8 9.2 12.2 14.1l4.9 1.9z" fill="#fff" />
      <path d="M24.8 9.2 17.1 16l1.6 4.9z" fill="#fff" fillOpacity="0.72" />
      <path d="M17.1 16v3.6l1.6-1.5z" fill="#fff" fillOpacity="0.5" />
      <circle cx="27.4" cy="6.4" r="4.1" strokeWidth="1.8" className="fill-signal stroke-canvas" />
    </svg>
  );
}
