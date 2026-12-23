import React, { useRef, useState } from 'react';
import { RiEyeLine, RiEyeOffLine } from '@remixicon/react';
import { CopyButton, IconButton } from '@/components/ui';
import { gsap, useGSAP, DUR, motion } from '@/lib/gsap';

const SCRAMBLE_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';

const maskOf = (value: string) => '•'.repeat(Math.min(32, Math.max(12, value.length)));

/**
 * One frame of a left-to-right text scramble at progress `p` (0..1): characters
 * not reached yet still show `from`, the moving window shows random glyphs, and
 * characters behind it have settled on `to`.
 */
function scrambleFrame(from: string, to: string, p: number): string {
  const n = Math.max(from.length, to.length);
  let out = '';
  for (let i = 0; i < n; i++) {
    const start = (i / n) * 0.6;
    if (p >= start + 0.4) {
      out += to[i] ?? '';
    } else if (p >= start) {
      out += SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
    } else {
      out += from[i] ?? '';
    }
  }
  return out;
}

function isOffscreen(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.top < 0 || r.bottom > window.innerHeight;
}

/**
 * The app's secret key: masked until revealed, with copy. Revealing scrambles the
 * mask into the key; when the key changes (rotated), the field scrolls into view,
 * reveals itself and scrambles the old value into the new one.
 */
export const SecretKeyField: React.FC<{
  label: React.ReactNode;
  value: string;
  hint?: React.ReactNode;
}> = ({ label, value, hint }) => {
  const root = useRef<HTMLDivElement>(null);
  const codeRef = useRef<HTMLElement>(null);
  const displayed = useRef<string | null>(null);
  const lastValue = useRef(value);
  const scramble = useRef<gsap.core.Tween | null>(null);
  const [shown, setShown] = useState(false);
  const [rotatedFor, setRotatedFor] = useState(value);

  // A rotated key reveals itself in the same render, so the effect below sees both changes once.
  if (rotatedFor !== value) {
    setRotatedFor(value);
    setShown(true);
  }

  useGSAP(
    () => {
      const el = codeRef.current;
      if (!el) {
        return;
      }
      const target = shown ? value : maskOf(value);
      const from = displayed.current;
      const rotated = lastValue.current !== value;
      lastValue.current = value;

      scramble.current?.kill();
      if (from === null || from === target || motion.reduced()) {
        el.textContent = target;
        displayed.current = target;
        return;
      }

      const delay = rotated && root.current && isOffscreen(root.current) ? 0.4 : 0;
      if (delay > 0) {
        root.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }

      const state = { p: 0 };
      scramble.current = gsap.to(state, {
        p: 1,
        delay,
        duration: rotated ? 0.9 : shown ? 0.5 : 0.24,
        ease: 'none',
        onUpdate: () => {
          el.textContent = scrambleFrame(from, target, state.p);
        },
        onComplete: () => {
          el.textContent = target;
        },
      });
      displayed.current = target;

      gsap.fromTo(
        el,
        { x: rotated ? 0 : -6, opacity: 0.5 },
        { x: 0, opacity: 1, delay, duration: DUR.enter, overwrite: 'auto' }
      );
      if (rotated) {
        gsap.fromTo(
          root.current,
          { scale: 0.985 },
          { scale: 1, delay, duration: DUR.story, ease: 'elastic.out(1, 0.5)' }
        );
      }
    },
    { scope: root, dependencies: [value, shown] }
  );

  return (
    <div ref={root} className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold text-ink">{label}</span>
      <div className="flex h-10 items-center gap-1 overflow-hidden rounded-control border border-line bg-raised/60 pl-3 pr-1">
        <code
          ref={codeRef}
          aria-label={shown ? undefined : 'Hidden secret key'}
          className="min-w-0 flex-1 truncate font-mono text-xs text-ink"
        />
        <IconButton label={shown ? 'Hide' : 'Reveal'} size="sm" onClick={() => setShown((s) => !s)}>
          {shown ? <RiEyeOffLine size={16} /> : <RiEyeLine size={16} />}
        </IconButton>
        <CopyButton value={value} />
      </div>
      {hint && <p className="text-xs text-ink-muted">{hint}</p>}
    </div>
  );
};
