import { cn } from '@/app/_lib/cn';
import { tokenize, type TokenKind } from '@/app/_lib/highlight';
import { CopyButton } from './copy-button';

/** Always dark ink, whatever the theme, so code reads as "the terminal" next to the UI. */
const TOKEN_CLASS: Record<TokenKind, string> = {
  comment: 'text-[#7d8da9] italic',
  string: 'text-[#8fe0b5]',
  keyword: 'text-[#a3b6ff]',
  number: 'text-[#ffb3ad]',
  fn: 'text-[#ffcf70]',
  prop: 'text-[#9fd4ff]',
  plain: '',
};

export interface CodeBlockProps {
  code: string;
  /** File name or caption in the header. */
  title: string;
  language?: string;
  className?: string;
}

export function CodeBlock({ code, title, language = 'js', className }: CodeBlockProps) {
  const tokens = tokenize(code);
  return (
    <figure
      className={cn(
        'm-0 min-w-0 overflow-hidden rounded-panel border border-[#22304d] bg-[#0f1a30] text-[#dfe6f3]',
        className
      )}
    >
      <figcaption className="flex items-center justify-between gap-2 border-b border-[#22304d] pl-3 pr-1">
        <span className="truncate py-2 text-xs font-semibold text-[#9aa7bf]">{title}</span>
        <span className="flex items-center gap-1">
          <span className="font-mono text-2xs text-[#7d8aa5]">{language}</span>
          <CopyButton
            value={code}
            label={`Copy ${title}`}
            className="text-[#9aa7bf] hover:bg-white/10 hover:text-white focus-visible:outline-[#a3b6ff]"
          />
        </span>
      </figcaption>
      <pre
        tabIndex={0}
        aria-label={title}
        className="scrollbar-thin max-h-[26rem] overflow-auto p-4 font-mono text-xs leading-relaxed focus-visible:outline-offset-[-2px]"
      >
        <code>
          {tokens.map((t, i) =>
            t.kind === 'plain' ? (
              t.text
            ) : (
              <span key={i} className={TOKEN_CLASS[t.kind]}>
                {t.text}
              </span>
            )
          )}
        </code>
      </pre>
    </figure>
  );
}
