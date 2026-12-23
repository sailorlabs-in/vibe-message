import React, { useRef, useState } from 'react';
import { RiCheckLine, RiFileCopyLine, RiEyeLine, RiEyeOffLine } from '@remixicon/react';
import toast from 'react-hot-toast';
import { gsap, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';
import { IconButton } from './Button';

async function writeClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export const CopyButton: React.FC<{
  value: string;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}> = ({ value, label = 'Copy', size = 'sm', className }) => {
  const [done, setDone] = useState(false);
  const icon = useRef<HTMLSpanElement>(null);
  const onCopy = async () => {
    if (!(await writeClipboard(value))) {
      toast.error('Copy failed. Select the text and copy it manually.');
      return;
    }
    setDone(true);
    if (icon.current && !motion.reduced()) {
      gsap.fromTo(icon.current, { scale: 0.6 }, { scale: 1, duration: 0.3, ease: 'back.out(2.2)' });
    }
    window.setTimeout(() => setDone(false), 1600);
  };
  return (
    <IconButton label={done ? 'Copied' : label} size={size} onClick={onCopy} className={className}>
      <span ref={icon} className="inline-flex">
        {done ? <RiCheckLine size={16} className="text-ok" /> : <RiFileCopyLine size={16} />}
      </span>
    </IconButton>
  );
};

export interface CopyFieldProps {
  label?: React.ReactNode;
  value: string;
  /** Mask the value until revealed (secret keys). */
  secret?: boolean;
  hint?: React.ReactNode;
  className?: string;
}

/** Read-only monospace value with copy (and reveal, for secrets). */
export const CopyField: React.FC<CopyFieldProps> = ({ label, value, secret, hint, className }) => {
  const [shown, setShown] = useState(!secret);
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && <span className="text-sm font-semibold text-ink">{label}</span>}
      <div className="flex h-10 items-center gap-1 rounded-control border border-line bg-raised/60 pl-3 pr-1">
        <code className="min-w-0 flex-1 truncate font-mono text-xs text-ink">
          {shown ? value : '•'.repeat(Math.min(32, Math.max(12, value.length)))}
        </code>
        {secret && (
          <IconButton
            label={shown ? 'Hide' : 'Reveal'}
            size="sm"
            onClick={() => setShown((s) => !s)}
          >
            {shown ? <RiEyeOffLine size={16} /> : <RiEyeLine size={16} />}
          </IconButton>
        )}
        <CopyButton value={value} />
      </div>
      {hint && <p className="text-xs text-ink-muted">{hint}</p>}
    </div>
  );
};
