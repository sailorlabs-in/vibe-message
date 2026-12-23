import React, { useState } from 'react';
import { cn } from '@/utils/cn';
import { CopyButton } from './Copy';

export interface CodeSample {
  /** Tab label, e.g. "npm", "React", "Node.js". */
  label: string;
  code: string;
  /** Shown faintly in the header, e.g. "ts", "bash". */
  language?: string;
}

export interface CodeBlockProps {
  /** One sample, or several shown as tabs. */
  samples: CodeSample[] | CodeSample;
  /** File name or caption in the header. */
  title?: string;
  className?: string;
  /** Max height before the body scrolls. */
  maxHeight?: number;
}

/**
 * Code is always dark ink regardless of theme, so it reads as "the terminal" next to the UI.
 * No syntax highlighter: keep samples short and well formatted.
 */
export const CodeBlock: React.FC<CodeBlockProps> = ({
  samples,
  title,
  className,
  maxHeight = 420,
}) => {
  const list = Array.isArray(samples) ? samples : [samples];
  const [i, setI] = useState(0);
  const current = list[Math.min(i, list.length - 1)];
  return (
    <div
      className={cn(
        'overflow-hidden rounded-panel border border-[#22304d] bg-[#0f1a30] text-[#dfe6f3]',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#22304d] pl-3 pr-1">
        <div className="scrollbar-none flex min-w-0 items-center gap-1 overflow-x-auto">
          {list.length > 1 ? (
            list.map((s, idx) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setI(idx)}
                className={cn(
                  'h-9 shrink-0 border-b-2 px-2 text-xs font-semibold transition-colors',
                  idx === i
                    ? 'border-[#ffb020] text-white'
                    : 'border-transparent text-[#8d9ab3] hover:text-white'
                )}
              >
                {s.label}
              </button>
            ))
          ) : (
            <span className="h-9 truncate py-2.5 text-xs font-semibold text-[#8d9ab3]">
              {title ?? current.label}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {current.language && (
            <span className="font-mono text-2xs text-[#5f6d88]">{current.language}</span>
          )}
          <CopyButton
            value={current.code}
            className="text-[#8d9ab3] hover:bg-white/10 hover:text-white"
          />
        </div>
      </div>
      <pre
        className="scrollbar-thin overflow-auto p-4 font-mono text-xs leading-relaxed"
        style={{ maxHeight }}
      >
        <code>{current.code}</code>
      </pre>
    </div>
  );
};
