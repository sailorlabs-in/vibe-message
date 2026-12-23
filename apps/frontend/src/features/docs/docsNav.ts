/**
 * Table of contents for the docs page. Every id here is rendered as a heading id in the
 * sections, so `/docs#<id>` deep links, the left nav, the "On this page" list and the
 * scrollspy all read from this one list. Change an id only together with its heading.
 */
export interface DocSubsection {
  id: string;
  title: string;
}

export interface DocSectionMeta {
  id: string;
  title: string;
  subsections: DocSubsection[];
}

export interface DocGroup {
  title: string;
  sections: DocSectionMeta[];
}

export const DOC_GROUPS: DocGroup[] = [
  {
    title: 'Getting started',
    sections: [
      {
        id: 'introduction',
        title: 'Introduction',
        subsections: [
          { id: 'how-it-works', title: 'How it works' },
          { id: 'credentials', title: 'App credentials' },
          { id: 'hosted-tier', title: 'Hosted tier and fair use' },
        ],
      },
      {
        id: 'quick-start',
        title: 'Quick start',
        subsections: [
          { id: 'qs-install', title: '1. Install the SDK' },
          { id: 'qs-service-worker', title: '2. Add the service worker' },
          { id: 'qs-register', title: '3. Register the browser' },
          { id: 'qs-send', title: '4. Send from your server' },
        ],
      },
    ],
  },
  {
    title: 'SDK',
    sections: [
      {
        id: 'service-worker',
        title: 'Service worker',
        subsections: [
          { id: 'sw-generate', title: 'Generate the file' },
          { id: 'sw-behaviour', title: 'What it does with a push' },
          { id: 'sw-customise', title: 'Customising it' },
        ],
      },
      {
        id: 'client-sdk',
        title: 'Client SDK',
        subsections: [
          { id: 'client-init', title: 'Initialise' },
          { id: 'client-register', title: 'Register a device' },
          { id: 'client-messages', title: 'Listen for messages' },
          { id: 'client-unregister', title: 'Unregister on sign-out' },
          { id: 'client-reference', title: 'Reference' },
        ],
      },
      {
        id: 'server-sdk',
        title: 'Server SDK',
        subsections: [
          { id: 'server-init', title: 'Initialise' },
          { id: 'server-send', title: 'Send a notification' },
          { id: 'server-targeting', title: 'Choose who receives it' },
          { id: 'server-silent', title: 'Silent notifications' },
          { id: 'server-schedule', title: 'Schedule for later' },
          { id: 'server-response', title: 'Response and errors' },
          { id: 'server-reference', title: 'Reference' },
        ],
      },
      {
        id: 'payload',
        title: 'Notification payload',
        subsections: [
          { id: 'payload-fields', title: 'Fields' },
          { id: 'payload-data', title: 'Custom data' },
          { id: 'payload-device', title: 'What the browser receives' },
        ],
      },
      {
        id: 'frameworks',
        title: 'React and Next.js',
        subsections: [
          { id: 'frameworks-provider', title: 'A notification provider' },
          { id: 'frameworks-layout', title: 'Wrap your app' },
          { id: 'frameworks-auth', title: 'Tie it to sign-in' },
        ],
      },
    ],
  },
  {
    title: 'Platform',
    sections: [
      {
        id: 'delivery',
        title: 'Delivery and tracking',
        subsections: [
          { id: 'delivery-flow', title: 'From send to screen' },
          { id: 'delivery-statuses', title: 'Statuses' },
          { id: 'delivery-failures', title: 'Failures and retries' },
        ],
      },
      {
        id: 'scheduling',
        title: 'Scheduled notifications',
        subsections: [
          { id: 'scheduling-how', title: 'How scheduling works' },
          { id: 'scheduling-dashboard', title: 'From the dashboard' },
        ],
      },
      {
        id: 'drip',
        title: 'Drip campaigns',
        subsections: [
          { id: 'drip-steps', title: 'Steps' },
          { id: 'drip-timing', title: 'When a step is sent' },
        ],
      },
      {
        id: 'members',
        title: 'App members and roles',
        subsections: [
          { id: 'members-share', title: 'Share an app' },
          { id: 'members-roles', title: 'What each role can do' },
        ],
      },
      {
        id: 'cron-jobs',
        title: 'HTTP cron jobs',
        subsections: [
          { id: 'cron-create', title: 'Create a job' },
          { id: 'cron-runs', title: 'Runs, logs and alerts' },
        ],
      },
      {
        id: 'limits',
        title: 'Limits and retention',
        subsections: [
          { id: 'limits-account', title: 'Account limits' },
          { id: 'limits-retention', title: 'History retention' },
          { id: 'limits-rate', title: 'Rate limits' },
        ],
      },
    ],
  },
  {
    title: 'Self-hosting',
    sections: [
      {
        id: 'self-hosting',
        title: 'Self-hosting',
        subsections: [
          { id: 'sh-what-runs', title: 'What runs' },
          { id: 'sh-env', title: 'Configure .env' },
          { id: 'sh-start', title: 'Start the stack' },
          { id: 'sh-external', title: 'External Postgres and Redis' },
          { id: 'sh-connect', title: 'Point the SDK at your server' },
          { id: 'sh-license', title: 'Licence check at boot' },
        ],
      },
    ],
  },
  {
    title: 'Reference',
    sections: [
      {
        id: 'rest-api',
        title: 'REST API',
        subsections: [
          { id: 'api-base-url', title: 'Base URL' },
          { id: 'api-encryption', title: 'Encrypted bodies' },
          { id: 'api-vapid', title: 'Get the VAPID key' },
          { id: 'api-register', title: 'Register a device' },
          { id: 'api-unregister', title: 'Unregister a device' },
          { id: 'api-send', title: 'Send a notification' },
          { id: 'api-track', title: 'Report delivery' },
          { id: 'api-health', title: 'Health' },
        ],
      },
      {
        id: 'errors',
        title: 'Errors',
        subsections: [
          { id: 'errors-format', title: 'Error body' },
          { id: 'errors-codes', title: 'Common codes' },
          { id: 'errors-sdk', title: 'Errors in the SDK' },
        ],
      },
      {
        id: 'troubleshooting',
        title: 'Troubleshooting',
        subsections: [
          { id: 'faq-nothing-in-foreground', title: 'Nothing shows while the tab is open' },
          { id: 'faq-permission', title: 'Permission was denied' },
          { id: 'faq-ios', title: 'iPhone and iPad' },
          { id: 'faq-wrong-key', title: 'Invalid payload encryption' },
          { id: 'faq-inactive', title: 'App is not activated' },
          { id: 'faq-missing-device', title: 'A user gets nothing' },
          { id: 'faq-replaced', title: 'Notifications replace each other' },
          { id: 'faq-sw-path', title: 'Service worker not found' },
        ],
      },
    ],
  },
];

export const DOC_SECTIONS: DocSectionMeta[] = DOC_GROUPS.flatMap((g) => g.sections);

/** Every heading id in page order: each section followed by its subsections. */
export const DOC_HEADING_IDS: string[] = DOC_SECTIONS.flatMap((s) => [
  s.id,
  ...s.subsections.map((sub) => sub.id),
]);

/** Maps any heading id (section or subsection) to the section it belongs to. */
export const SECTION_OF: Record<string, string> = Object.fromEntries(
  DOC_SECTIONS.flatMap((s) => [[s.id, s.id], ...s.subsections.map((sub) => [sub.id, s.id])])
);

export const sectionMeta = (id: string): DocSectionMeta =>
  DOC_SECTIONS.find((s) => s.id === id) ?? DOC_SECTIONS[0];

export const subsectionTitle = (sectionId: string, id: string): string =>
  sectionMeta(sectionId).subsections.find((s) => s.id === id)?.title ?? id;

/** Public base URL of the hosted gateway (the SDK default). */
export const CLOUD_API = 'https://vibemessage.sailorlabs.in/api';
