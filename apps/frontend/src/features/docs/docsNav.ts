/**
 * Table of contents for the docs page. Every id here is rendered as a heading id in the
 * sections, so `/docs#<id>` deep links, the left nav, the "In this section" list and the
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

const s = (id: string, title: string): DocSubsection => ({ id, title });

export const DOC_GROUPS: DocGroup[] = [
  {
    title: 'Getting started',
    sections: [
      {
        id: 'introduction',
        title: 'Introduction',
        subsections: [
          s('how-it-works', 'How it works'),
          s('concepts', 'Key concepts'),
          s('credentials', 'App credentials'),
          s('hosted-tier', 'Hosted tier and fair use'),
        ],
      },
      {
        id: 'quick-start',
        title: 'Quick start',
        subsections: [
          s('qs-account', '1. Create an app'),
          s('qs-install', '2. Install the SDK'),
          s('qs-service-worker', '3. Add the service worker'),
          s('qs-register', '4. Register the browser'),
          s('qs-send', '5. Send from your server'),
          s('qs-verify', '6. Check it arrived'),
        ],
      },
    ],
  },
  {
    title: 'SDK',
    sections: [
      {
        id: 'sdk-package',
        title: 'The vibe-message package',
        subsections: [
          s('sdk-exports', 'What it exports'),
          s('sdk-runtime', 'Runtimes and formats'),
          s('sdk-versions', 'Versions and compatibility'),
        ],
      },
      {
        id: 'service-worker',
        title: 'Service worker',
        subsections: [
          s('sw-generate', 'Generate the file'),
          s('sw-push', 'The push handler'),
          s('sw-click', 'The click handler'),
          s('sw-lifecycle', 'Install and activate'),
          s('sw-scope', 'Path, scope and baseUrl'),
          s('sw-own', 'Use your own service worker'),
          s('sw-customise', 'Customising the file'),
        ],
      },
      {
        id: 'client-sdk',
        title: 'Client SDK',
        subsections: [
          s('client-init', 'initNotificationClient'),
          s('client-register', 'registerDevice'),
          s('client-register-steps', 'What registerDevice does'),
          s('client-register-errors', 'registerDevice errors'),
          s('client-messages', 'Message callbacks'),
          s('client-unregister', 'unregisterDevice'),
          s('client-reference', 'Reference'),
        ],
      },
      {
        id: 'server-sdk',
        title: 'Server SDK',
        subsections: [
          s('server-init', 'initServerClient'),
          s('server-send', 'notification'),
          s('server-targeting', 'Choosing recipients'),
          s('server-silent', 'silentNotification'),
          s('server-schedule', 'scheduledAt'),
          s('server-response', 'Return value'),
          s('server-errors', 'Errors'),
          s('server-reference', 'Reference'),
        ],
      },
      {
        id: 'payload',
        title: 'Notification payload',
        subsections: [
          s('payload-fields', 'Fields'),
          s('payload-rendering', 'How browsers show it'),
          s('payload-data', 'Custom data'),
          s('payload-limits', 'Size limits'),
          s('payload-device', 'What the browser receives'),
        ],
      },
      {
        id: 'frameworks',
        title: 'Framework guides',
        subsections: [
          s('frameworks-vanilla', 'Plain JavaScript'),
          s('frameworks-react', 'React'),
          s('frameworks-next', 'Next.js App Router'),
          s('frameworks-vue', 'Vue'),
          s('frameworks-auth', 'Sign-in and sign-out'),
          s('frameworks-backend', 'Sending from a backend route'),
        ],
      },
    ],
  },
  {
    title: 'SDK features',
    sections: [
      {
        id: 'subscriptions',
        title: 'Subscriptions and users',
        subsections: [
          s('sub-support', 'Support and permission'),
          s('sub-refresh', 'Subscription refresh'),
          s('sub-login', 'Login and logout'),
          s('sub-clicks', 'Click handling'),
        ],
      },
      {
        id: 'targeting',
        title: 'Topics, properties and mute',
        subsections: [
          s('tgt-topics', 'Topics'),
          s('tgt-properties', 'Properties'),
          s('tgt-server', 'Targeting from the server'),
          s('tgt-mute', 'Mute'),
        ],
      },
      {
        id: 'rich',
        title: 'Rich notifications',
        subsections: [s('rich-actions', 'Action buttons'), s('rich-fields', 'Other rich fields')],
      },
      {
        id: 'delivery-options',
        title: 'Delivery options',
        subsections: [
          s('opt-headers', 'TTL, urgency and collapse key'),
          s('opt-idempotency', 'Idempotency'),
          s('opt-batch', 'sendEach'),
          s('opt-status', 'Status and stats'),
          s('opt-cancel', 'cancelScheduled'),
          s('opt-quiet', 'Quiet hours and frequency cap'),
        ],
      },
      {
        id: 'inbox',
        title: 'In-app inbox',
        subsections: [
          s('inbox-hash', 'The user hash'),
          s('inbox-client', 'Reading the inbox'),
          s('inbox-widget', 'Inbox widget'),
        ],
      },
      {
        id: 'widgets',
        title: 'UI widgets',
        subsections: [
          s('ui-soft-ask', 'Soft-ask prompt'),
          s('ui-preferences', 'Preference center'),
          s('ui-toasts', 'Foreground toasts'),
          s('ui-ios', 'iOS install guide'),
        ],
      },
      {
        id: 'react-bindings',
        title: 'React bindings',
        subsections: [
          s('react-provider', 'VibeProvider'),
          s('react-hooks', 'Hooks'),
          s('react-components', 'Components'),
        ],
      },
      {
        id: 'cli',
        title: 'CLI',
        subsections: [s('cli-init', 'init'), s('cli-test', 'test'), s('cli-doctor', 'doctor')],
      },
      {
        id: 'upgrading',
        title: 'Upgrading from 1.1',
        subsections: [s('upgrade-steps', 'Steps'), s('upgrade-compat', 'What stays the same')],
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
          s('delivery-flow', 'From send to screen'),
          s('delivery-statuses', 'Statuses and who sets them'),
          s('delivery-retries', 'Retries'),
          s('delivery-expired', 'Expired subscriptions'),
          s('delivery-queues', 'Queues and timing'),
        ],
      },
      {
        id: 'scheduling',
        title: 'Scheduled notifications',
        subsections: [
          s('scheduling-how', 'How scheduling works'),
          s('scheduling-issue', 'How each push is sent once'),
          s('scheduling-examples', 'Examples'),
          s('scheduling-cancel', 'Listing and cancelling'),
        ],
      },
      {
        id: 'drip',
        title: 'Drip campaigns',
        subsections: [
          s('drip-steps', 'Campaigns and steps'),
          s('drip-timing', 'When a step is sent'),
          s('drip-example', 'A worked example'),
          s('drip-dedupe', 'Editing and turning off'),
        ],
      },
      {
        id: 'encryption',
        title: 'Encryption',
        subsections: [
          s('enc-transit', 'Requests to the API'),
          s('enc-node', 'Encrypt in Node.js'),
          s('enc-python', 'Encrypt in Python'),
          s('enc-rest', 'Stored notifications'),
          s('enc-push', 'Between server and browser'),
        ],
      },
      {
        id: 'dashboard',
        title: 'Dashboard',
        subsections: [
          s('dash-accounts', 'Accounts and approval'),
          s('dash-apps', 'Apps'),
          s('dash-keys', 'Rotating the secret key'),
          s('dash-composer', 'Sending from the dashboard'),
          s('dash-history', 'History and logs'),
          s('dash-subscribers', 'Subscribers'),
          s('dash-system-notifications', 'Dashboard notifications'),
          s('dash-admin', 'Super-admin console'),
        ],
      },
      {
        id: 'members',
        title: 'App members and roles',
        subsections: [s('members-share', 'Share an app'), s('members-roles', 'Role matrix')],
      },
      {
        id: 'cron-jobs',
        title: 'HTTP cron jobs',
        subsections: [
          s('cron-create', 'Settings'),
          s('cron-schedule', 'Schedules and time zones'),
          s('cron-execution', 'How a run executes'),
          s('cron-runs', 'Logs, run now and pausing'),
          s('cron-alerts', 'Failure alerts'),
        ],
      },
      {
        id: 'limits',
        title: 'Limits and retention',
        subsections: [
          s('limits-account', 'Account limits'),
          s('limits-retention', 'History retention'),
          s('limits-rate', 'Rate limits'),
          s('limits-size', 'Size limits'),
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
          s('sh-what-runs', 'What runs'),
          s('sh-differences', 'How it differs from hosted'),
          s('sh-env', 'Configure .env'),
          s('sh-start', 'Start the stack'),
          s('sh-proxy', 'HTTPS and a reverse proxy'),
          s('sh-external', 'External Postgres and Redis'),
          s('sh-connect', 'Point the SDK at your server'),
          s('sh-license', 'Licence check at boot'),
          s('sh-upgrade', 'Upgrading'),
          s('sh-backup', 'Backups'),
        ],
      },
      {
        id: 'configuration',
        title: 'Configuration reference',
        subsections: [
          s('config-app', 'Application'),
          s('config-database', 'Database'),
          s('config-auth', 'Auth and super admin'),
          s('config-vapid', 'Web push (VAPID)'),
          s('config-http', 'HTTP, CORS and Swagger'),
          s('config-redis', 'Redis'),
          s('config-smtp', 'Email (SMTP)'),
          s('config-enterprise', 'Self-hosted and licence'),
          s('config-internal', 'Internal app and encryption'),
          s('config-workers', 'Workers, logs and rate limits'),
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
          s('api-base-url', 'Base URL and prefix'),
          s('api-auth', 'Authentication'),
          s('api-vapid', 'GET /sdk/vapid-public-key'),
          s('api-register', 'POST /sdk/register-device'),
          s('api-unregister', 'POST /sdk/unregister-device'),
          s('api-send', 'POST /push/send'),
          s('api-track', 'POST /sdk/track'),
          s('api-track-event', 'POST /sdk/track-event'),
          s('api-refresh', 'POST /sdk/refresh-subscription'),
          s('api-device-features', 'POST /sdk/topics, properties, mute'),
          s('api-inbox', 'POST /sdk/inbox'),
          s('api-batch', 'POST /push/batch'),
          s('api-status', 'POST /push/status and cancel'),
          s('api-health', 'GET /health'),
          s('api-license', 'GET /user/verify-license'),
        ],
      },
      {
        id: 'errors',
        title: 'Errors',
        subsections: [
          s('errors-format', 'Error body'),
          s('errors-sdk', 'Errors in the SDK'),
          s('errors-catalogue', 'Every error code'),
        ],
      },
      {
        id: 'troubleshooting',
        title: 'Troubleshooting',
        subsections: [
          s('faq-nothing-in-foreground', 'Nothing shows while the tab is open'),
          s('faq-permission', 'Permission denied'),
          s('faq-no-sw', 'Service worker fails to register'),
          s('faq-ios', 'iPhone and iPad'),
          s('faq-browsers', 'Firefox and Safari differences'),
          s('faq-wrong-key', 'Invalid payload encryption'),
          s('faq-app-not-found', 'App not found'),
          s('faq-missing-device', 'A user gets nothing'),
          s('faq-expired', 'Devices keep expiring'),
          s('faq-vapid', 'VAPID key changed'),
          s('faq-cors', 'CORS errors'),
          s('faq-self-hosted-url', 'Self-hosted baseUrl'),
          s('faq-replaced', 'Notifications replace each other'),
          s('faq-scheduled', 'A scheduled notification never arrived'),
        ],
      },
    ],
  },
];

export const DOC_SECTIONS: DocSectionMeta[] = DOC_GROUPS.flatMap((g) => g.sections);

/** Every heading id in page order: each section followed by its subsections. */
export const DOC_HEADING_IDS: string[] = DOC_SECTIONS.flatMap((sec) => [
  sec.id,
  ...sec.subsections.map((sub) => sub.id),
]);

/** Maps any heading id (section or subsection) to the section it belongs to. */
export const SECTION_OF: Record<string, string> = Object.fromEntries(
  DOC_SECTIONS.flatMap((sec) => [
    [sec.id, sec.id],
    ...sec.subsections.map((sub) => [sub.id, sec.id]),
  ])
);

export const sectionMeta = (id: string): DocSectionMeta =>
  DOC_SECTIONS.find((sec) => sec.id === id) ?? DOC_SECTIONS[0];

export const subsectionTitle = (sectionId: string, id: string): string =>
  sectionMeta(sectionId).subsections.find((sub) => sub.id === id)?.title ?? id;

/** Public base URL of the hosted gateway (the SDK default). */
export const CLOUD_API = 'https://vibemessage.sailorlabs.in/api';
