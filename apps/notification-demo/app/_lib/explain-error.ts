import type { StepKey } from './types';

export interface ErrorHelp {
  title: string;
  fix: string;
}

interface Rule {
  test: RegExp;
  help: ErrorHelp;
}

/**
 * The SDK throws plain Errors (the gateway's `message`, or the browser's own), so these
 * hints match on the text. They only add a suggested fix; the raw message is always shown.
 */
const RULES: Rule[] = [
  {
    test: /cannot (post|get) |\b404\b/i,
    help: {
      title: 'This gateway does not have this feature yet',
      fix: 'Topics, mute, actions and the other SDK 1.2 features need a gateway on Vibe Message 1.2 or later. Update the server, or keep to the basic steps.',
    },
  },
  {
    test: /permission|denied|blocked/i,
    help: {
      title: 'Notifications are blocked for this site',
      fix: 'Open the site settings (the icon left of the address bar), set Notifications to Allow, then reload the page.',
    },
  },
  {
    test: /service ?workers? .*not supported|push notifications are not supported|pushmanager/i,
    help: {
      title: 'This browser cannot receive web push here',
      fix: 'Use a current Chrome, Edge, Firefox or Safari on HTTPS or localhost. On iPhone and iPad, add the page to the Home Screen first.',
    },
  },
  {
    test: /failed to fetch|networkerror|load failed|network request failed/i,
    help: {
      title: 'The gateway did not answer',
      fix: 'Check the base URL in step 1 and that the gateway is running. A gateway on another origin must allow this page in CORS.',
    },
  },
  {
    test: /vapid/i,
    help: {
      title: 'No VAPID key came back from the gateway',
      fix: 'The base URL must point at the gateway, so that <base>/api/sdk/vapid-public-key answers.',
    },
  },
  {
    test: /not activ|inactive|deactivated/i,
    help: {
      title: 'This app is turned off',
      fix: 'Activate it again on the app page in the dashboard.',
    },
  },
  {
    test: /decrypt|invalid.*key|key.*invalid|unauthori[sz]ed|forbidden|app not found|not found/i,
    help: {
      title: 'The keys do not match this app',
      fix: 'Copy the App ID, public key and secret key from the same app in the dashboard, then save them in step 1.',
    },
  },
  {
    test: /push service|aborterror|registration failed|subscribe/i,
    help: {
      title: "The browser's push service refused the subscription",
      fix: 'Remove the subscription and register again. In Brave, turn on "Use Google services for push messaging" in settings.',
    },
  },
];

const FALLBACK: Record<StepKey, ErrorHelp> = {
  permission: {
    title: 'The permission prompt did not finish',
    fix: 'Try again. If no prompt shows, allow notifications in the site settings.',
  },
  register: {
    title: 'This browser could not be registered',
    fix: 'Check the keys in step 1, then open the browser console for details and try again.',
  },
  send: {
    title: 'The notification was not sent',
    fix: 'Check the App ID and secret key in step 1, and that the gateway and worker are running.',
  },
  prefs: {
    title: 'The preference change did not go through',
    fix: 'Register this browser in step 3 first, then try again. Older gateways do not support topics or mute.',
  },
};

export function explainError(message: string, step: StepKey): ErrorHelp {
  return RULES.find((r) => r.test.test(message))?.help ?? FALLBACK[step];
}
