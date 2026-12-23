/** Realistic sends the hero cycles through. Strings stay short so the code fits at 360px. */
export interface HeroScenario {
  key: string;
  app: string;
  title: string;
  body: string;
  icon: string;
  user: string;
}

export const HERO_SCENARIOS: HeroScenario[] = [
  {
    key: 'order',
    app: 'Northwind Shop',
    title: 'Order #4821 shipped',
    body: 'Arrives Thursday by 6 pm.',
    icon: 'solar:box-bold',
    user: 'user_42',
  },
  {
    key: 'sign-in',
    app: 'Northwind',
    title: 'New sign-in on Firefox',
    body: 'Not you? Review it now.',
    icon: 'solar:lock-password-bold',
    user: 'user_42',
  },
  {
    key: 'deploy',
    app: 'Northwind CI',
    title: 'Deploy finished',
    body: 'main is live in 48 seconds.',
    icon: 'solar:rocket-2-bold',
    user: 'user_42',
  },
];

export type TokenKind = 'kw' | 'fn' | 'prop' | 'str' | 'punc';
export type CodeToken = [text: string, kind: TokenKind];

/** The `server.notification()` call for a scenario, as coloured tokens per line. */
export function scenarioCode(s: HeroScenario): CodeToken[][] {
  return [
    [
      ['await ', 'kw'],
      ['server', 'prop'],
      ['.', 'punc'],
      ['notification', 'fn'],
      ['({', 'punc'],
    ],
    [
      ['  notificationData', 'prop'],
      [': {', 'punc'],
    ],
    [
      ['    title', 'prop'],
      [': ', 'punc'],
      [`'${s.title}'`, 'str'],
      [',', 'punc'],
    ],
    [
      ['    body', 'prop'],
      [': ', 'punc'],
      [`'${s.body}'`, 'str'],
      [',', 'punc'],
    ],
    [['  },', 'punc']],
    [
      ['  externalUsers', 'prop'],
      [': [', 'punc'],
      [`'${s.user}'`, 'str'],
      ['],', 'punc'],
    ],
    [['});', 'punc']],
  ];
}
