/** A tiny JS/TS tokenizer for the short, known snippets on this page. Not a general parser. */
export type TokenKind = 'comment' | 'string' | 'keyword' | 'number' | 'fn' | 'prop' | 'plain';

export interface Token {
  kind: TokenKind;
  text: string;
}

const TOKEN_RE =
  /(\/\/.*$)|('(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|"(?:[^"\\]|\\.)*")|\b(const|let|await|async|import|from|export|new|return|true|false|null|undefined|process)\b|\b(\d+(?:\.\d+)?)\b|([A-Za-z_$][\w$]*)(?=\s*\()|([A-Za-z_$][\w$]*)(?=\s*:(?!:))/gm;

const KINDS: TokenKind[] = ['comment', 'string', 'keyword', 'number', 'fn', 'prop'];

export function tokenize(code: string): Token[] {
  const tokens: Token[] = [];
  let last = 0;
  for (const match of code.matchAll(TOKEN_RE)) {
    const index = match.index ?? 0;
    if (index > last) {
      tokens.push({ kind: 'plain', text: code.slice(last, index) });
    }
    const group = match.findIndex((g, i) => i > 0 && g !== undefined);
    tokens.push({ kind: KINDS[group - 1] ?? 'plain', text: match[0] });
    last = index + match[0].length;
  }
  if (last < code.length) {
    tokens.push({ kind: 'plain', text: code.slice(last) });
  }
  return tokens;
}
