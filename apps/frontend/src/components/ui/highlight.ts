/**
 * Tiny dependency-free syntax highlighter for the always-dark code blocks.
 *
 * Each language is an ordered list of sticky regex rules. At every position the first rule that
 * matches wins; when none does, one character is emitted as plain text. Identifiers are consumed
 * whole by a final plain rule, so keywords never match inside a longer name.
 */

export type TokenType =
  | 'comment'
  | 'string'
  | 'number'
  | 'keyword'
  | 'constant'
  | 'type'
  | 'function'
  | 'property'
  | 'tag'
  | 'attr'
  | 'variable'
  | 'operator'
  | 'punct';

export interface Token {
  type: TokenType | null;
  value: string;
}

type Rule = [TokenType | null, RegExp];

const r = (source: RegExp): RegExp =>
  new RegExp(source.source, `${source.flags.replace('y', '')}y`);

const JS_KEYWORDS =
  'import|from|export|default|const|let|var|function|return|if|else|for|while|do|of|in|new|async|await|try|catch|finally|throw|class|extends|implements|interface|type|enum|public|private|protected|readonly|as|typeof|keyof|instanceof|void|switch|case|break|continue|static|get|set|declare|module|namespace|satisfies|yield|delete';

const jsRules = (jsx: boolean): Rule[] => [
  ['comment', r(/\/\/[^\n]*|\/\*[\s\S]*?\*\//)],
  ['string', r(/`(?:\\[\s\S]|[^`\\])*`/)],
  ['string', r(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/)],
  ...(jsx
    ? ([
        ['tag', r(/<\/?(?=[A-Za-z>])[\w.]*/)],
        ['attr', r(/\b[a-zA-Z-]+(?==[{"'])/)],
      ] as Rule[])
    : []),
  ['number', r(/\b(?:0[xX][\da-fA-F]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?n?)\b/)],
  ['keyword', r(new RegExp(`\\b(?:${JS_KEYWORDS})\\b`))],
  ['constant', r(/\b(?:true|false|null|undefined|this|super|NaN|Infinity)\b/)],
  ['type', r(/\b(?:string|number|boolean|unknown|any|never|object|bigint|symbol)\b(?!\s*:)/)],
  ['type', r(/\b[A-Z][\w$]*\b/)],
  ['function', r(/[a-zA-Z_$][\w$]*(?=\s*(?:<[\w\s,[\]|]*>)?\()/)],
  ['property', r(/(?<=\.)[a-zA-Z_$][\w$]*/)],
  ['property', r(/(?<=(?:^|[{,])[ \t]*)[a-zA-Z_$][\w$]*(?=\??:(?!:))/m)],
  [null, r(/[a-zA-Z_$][\w$]*/)],
  ['operator', r(/=>|\.\.\.|[=!]==?|[<>]=?|&&|\|\||\?\?|[+\-*/%&|^~?]=?/)],
  ['punct', r(/[{}()[\];,.:]/)],
];

const jsonRules: Rule[] = [
  ['property', r(/"(?:\\.|[^"\\])*"(?=\s*:)/)],
  ['string', r(/"(?:\\.|[^"\\])*"/)],
  ['number', r(/-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/)],
  ['constant', r(/\b(?:true|false|null)\b/)],
  ['punct', r(/[{}[\],:]/)],
];

const bashRules: Rule[] = [
  ['comment', r(/(?<=^|\s)#[^\n]*/m)],
  ['string', r(/'[^']*'|"(?:\\.|[^"\\])*"/)],
  ['variable', r(/\$\{[^}]*\}|\$[A-Za-z_]\w*|\$\d/)],
  ['property', r(/\b[A-Z_][A-Z0-9_]*(?==)/)],
  [
    'keyword',
    r(/\b(?:if|then|else|elif|fi|for|in|do|done|while|case|esac|export|function|return|local)\b/),
  ],
  ['function', r(/(?<=(?:^|[|;&(]|&&)[ \t]*)(?:sudo[ \t]+)?[A-Za-z_./][\w./-]*/m)],
  ['attr', r(/(?<=\s)--?[A-Za-z][\w-]*/)],
  ['number', r(/\b\d+(?:\.\d+)*\b/)],
  [null, r(/[A-Za-z_][\w./@:-]*/)],
  ['operator', r(/&&|\|\||[|><=]/)],
  ['punct', r(/[\\;()]/)],
];

const pyRules: Rule[] = [
  ['comment', r(/#[^\n]*/)],
  [
    'string',
    r(/[rbfuRBFU]{0,2}(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/),
  ],
  ['attr', r(/@[\w.]+/)],
  ['number', r(/\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?\b/)],
  [
    'keyword',
    r(
      /\b(?:import|from|as|def|return|if|elif|else|for|in|while|try|except|finally|with|class|lambda|not|and|or|is|pass|raise|async|await|yield|global|nonlocal|del|assert|break|continue)\b/
    ),
  ],
  ['constant', r(/\b(?:True|False|None|self)\b/)],
  ['type', r(/\b[A-Z]\w*\b/)],
  ['function', r(/[A-Za-z_]\w*(?=\s*\()/)],
  ['property', r(/(?<=\.)[A-Za-z_]\w*/)],
  [null, r(/[A-Za-z_]\w*/)],
  ['operator', r(/[=!<>]=?|[+\-*/%&|^~]=?|->/)],
  ['punct', r(/[{}()[\];,.:]/)],
];

const envRules: Rule[] = [
  ['comment', r(/(?<=^|\s)#[^\n]*/m)],
  ['property', r(/^[ \t]*(?:export[ \t]+)?[A-Za-z_][\w.]*(?=[ \t]*=)/m)],
  ['operator', r(/=/)],
  ['string', r(/(?<==)[^\n#]+/)],
];

const yamlRules: Rule[] = [
  ['comment', r(/(?<=^|\s)#[^\n]*/m)],
  ['property', r(/(?<=^[ \t]*(?:-[ \t]+)?)[\w./-]+(?=:(?:\s|$))/m)],
  ['string', r(/'[^'\n]*'|"(?:\\.|[^"\\\n])*"/)],
  ['constant', r(/\b(?:true|false|null|yes|no|on|off)\b/)],
  ['number', r(/\b\d+(?:\.\d+)?\b/)],
  ['variable', r(/\$\{[^}]*\}/)],
  ['punct', r(/[-:|>[\]{},]/)],
];

const htmlRules: Rule[] = [
  ['comment', r(/<!--[\s\S]*?-->/)],
  ['tag', r(/<\/?[\w:-]+|\/?>/)],
  ['attr', r(/\b[\w:-]+(?=\s*=)/)],
  ['string', r(/"[^"]*"|'[^']*'/)],
  ['operator', r(/=/)],
];

const dockerRules: Rule[] = [
  ['comment', r(/(?<=^|\s)#[^\n]*/m)],
  [
    'keyword',
    r(
      /^[ \t]*(?:FROM|RUN|CMD|COPY|ADD|ENV|ARG|EXPOSE|WORKDIR|ENTRYPOINT|USER|VOLUME|LABEL|HEALTHCHECK|AS)\b|\bAS\b/m
    ),
  ],
  ['string', r(/"(?:\\.|[^"\\])*"/)],
  ['variable', r(/\$\{[^}]*\}|\$[A-Za-z_]\w*/)],
  ['attr', r(/(?<=\s)--?[A-Za-z][\w-]*/)],
  ['number', r(/\b\d+\b/)],
];

const nginxRules: Rule[] = [
  ['comment', r(/(?<=^|\s)#[^\n]*/m)],
  ['keyword', r(/(?<=^[ \t]*)[a-z_]+(?=[\s;{])/m)],
  ['string', r(/'[^']*'|"(?:\\.|[^"\\])*"/)],
  ['variable', r(/\$[A-Za-z_]\w*/)],
  ['number', r(/\b\d+[kmsMG]?\b/)],
  [null, r(/[^\s;{}#$'"]+/)],
  ['punct', r(/[{};]/)],
];

const cronRules: Rule[] = [
  ['number', r(/\d+/)],
  ['operator', r(/[*/,-]/)],
  ['comment', r(/#[^\n]*/)],
];

const LANGS: Record<string, Rule[]> = {
  ts: jsRules(false),
  tsx: jsRules(true),
  json: jsonRules,
  bash: bashRules,
  py: pyRules,
  env: envRules,
  yaml: yamlRules,
  html: htmlRules,
  docker: dockerRules,
  cron: cronRules,
  nginx: nginxRules,
};

const ALIASES: Record<string, string> = {
  typescript: 'ts',
  js: 'ts',
  javascript: 'ts',
  mjs: 'ts',
  cjs: 'ts',
  jsx: 'tsx',
  jsonc: 'json',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  console: 'bash',
  terminal: 'bash',
  python: 'py',
  dotenv: 'env',
  ini: 'env',
  yml: 'yaml',
  xml: 'html',
  svg: 'html',
  dockerfile: 'docker',
  conf: 'nginx',
  caddy: 'nginx',
};

const resolve = (lang?: string): string | undefined => {
  if (!lang) {
    return undefined;
  }
  const key = lang.toLowerCase();
  return LANGS[key] ? key : ALIASES[key];
};

const tokenizeWith = (code: string, rules: Rule[]): Token[] => {
  const out: Token[] = [];
  const push = (type: TokenType | null, value: string) => {
    const last = out[out.length - 1];
    if (last && last.type === type) {
      last.value += value;
    } else {
      out.push({ type, value });
    }
  };
  let i = 0;
  while (i < code.length) {
    let matched = false;
    for (const [type, re] of rules) {
      re.lastIndex = i;
      const m = re.exec(code);
      if (m && m[0].length > 0) {
        push(type, m[0]);
        i += m[0].length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      push(null, code[i]);
      i += 1;
    }
  }
  return out;
};

/** HTTP: request line + headers, then the body highlighted as JSON. */
const tokenizeHttp = (code: string): Token[] => {
  const split = code.search(/\n\s*\n/);
  const head = split === -1 ? code : code.slice(0, split);
  const body = split === -1 ? '' : code.slice(split);
  const headRules: Rule[] = [
    ['keyword', r(/^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/m)],
    ['property', r(/^[\w-]+(?=:)/m)],
    ['string', r(/(?<=:[ \t])[^\n]+/)],
    ['number', r(/\bHTTP\/[\d.]+(?:\s+\d{3})?/)],
  ];
  return [...tokenizeWith(head, headRules), ...tokenizeWith(body, jsonRules)];
};

/** Split `code` into coloured tokens. Unknown languages come back as one plain token. */
export const tokenize = (code: string, language?: string): Token[] => {
  const key = language?.toLowerCase() === 'http' ? 'http' : resolve(language);
  if (key === 'http') {
    return tokenizeHttp(code);
  }
  const rules = key ? LANGS[key] : undefined;
  if (!rules) {
    return [{ type: null, value: code }];
  }
  return tokenizeWith(code, rules);
};
