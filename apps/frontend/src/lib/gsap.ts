/**
 * Single GSAP entry point. Always import gsap, ScrollTrigger and useGSAP from here so
 * plugins are registered exactly once.
 *
 * Rules (see DESIGN.md "Motion"):
 * - Animate inside `useGSAP(() => { ... }, { scope: ref })` so everything is reverted on unmount.
 * - Wrap event-handler animations with `contextSafe` from useGSAP.
 * - Respect reduced motion: use `motion.reduced()` or `gsap.matchMedia()` with `MQ.reduce`.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP, ScrollTrigger, MotionPathPlugin);

gsap.defaults({ ease: 'power3.out', duration: 0.32 });

/** Durations in seconds. Exits are faster than entrances. */
export const DUR = {
  micro: 0.14,
  enter: 0.26,
  exit: 0.16,
  story: 0.6,
} as const;

export const EASE = {
  out: 'power3.out',
  in: 'power2.in',
  inOut: 'power2.inOut',
  spring: 'back.out(1.6)',
} as const;

export const MQ = {
  reduce: '(prefers-reduced-motion: reduce)',
  motionOk: '(prefers-reduced-motion: no-preference)',
} as const;

export const motion = {
  /** True when the user asked the OS for reduced motion. */
  reduced(): boolean {
    return typeof window !== 'undefined' && window.matchMedia(MQ.reduce).matches;
  },
};

export { gsap, ScrollTrigger, MotionPathPlugin, useGSAP };
