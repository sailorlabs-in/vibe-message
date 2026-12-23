import React, { useRef } from 'react';
import { RiEyeLine, RiEyeOffLine } from '@remixicon/react';
import { CopyButton, IconButton } from '@/components/ui';
import { gsap, useGSAP, motion } from '@/lib/gsap';

const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz0123456789';
const SCRAMBLE_S = 0.6;

const masked = (value: string) => '•'.repeat(Math.min(32, Math.max(12, value.length)));

const randomGlyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];

interface LicenseKeyFieldProps {
  value: string;
  shown: boolean;
  onShownChange: (shown: boolean) => void;
  hint?: React.ReactNode;
}

/**
 * The license key with reveal and copy. Revealing (or a new key arriving while shown)
 * decodes the key left to right through a short text scramble; hiding masks it at once.
 * The text is written by the effect, never by React, so the scramble frames and React
 * never fight over the same text node. Screen readers get the plain value.
 */
export const LicenseKeyField: React.FC<LicenseKeyFieldProps> = ({
  value,
  shown,
  onShownChange,
  hint,
}) => {
  const root = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLElement>(null);
  const last = useRef<{ shown: boolean; value: string } | null>(null);

  useGSAP(
    () => {
      const el = text.current;
      if (!el) {
        return;
      }
      const prev = last.current;
      last.current = { shown, value };
      const final = shown ? value : masked(value);
      const decode = shown && !!prev && (!prev.shown || prev.value !== value);
      if (!decode || motion.reduced()) {
        el.textContent = final;
        return;
      }
      const state = { p: 0 };
      gsap.to(state, {
        p: 1,
        duration: SCRAMBLE_S,
        ease: 'power1.inOut',
        onUpdate: () => {
          const settled = Math.floor(state.p * value.length);
          let out = value.slice(0, settled);
          for (let i = settled; i < value.length; i++) {
            const c = value[i];
            out += c === '-' || c === '_' ? c : randomGlyph();
          }
          el.textContent = out;
        },
        onComplete: () => {
          el.textContent = final;
        },
      });
      gsap.fromTo(el, { opacity: 0.55 }, { opacity: 1, duration: SCRAMBLE_S, ease: 'none' });
    },
    { dependencies: [shown, value], scope: root }
  );

  return (
    <div ref={root} className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold text-ink">License key</span>
      <div className="flex h-10 items-center gap-1 rounded-control border border-line bg-raised/60 pl-3 pr-1">
        <code
          ref={text}
          aria-hidden
          className="min-w-0 flex-1 truncate font-mono text-xs text-ink"
        />
        <span className="sr-only">{shown ? value : 'License key hidden'}</span>
        <IconButton
          label={shown ? 'Hide' : 'Reveal'}
          size="sm"
          onClick={() => onShownChange(!shown)}
        >
          {shown ? <RiEyeOffLine size={16} /> : <RiEyeLine size={16} />}
        </IconButton>
        <CopyButton value={value} label="Copy license key" />
      </div>
      {hint && <p className="text-xs text-ink-muted">{hint}</p>}
    </div>
  );
};
