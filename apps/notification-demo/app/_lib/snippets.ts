import { toApiUrl } from './config-storage';
import { DEMO_TOPICS } from './topics';
import type { DemoConfig, SendExtras, SendTarget } from './types';

/** Quotes a value as a JS string literal for the snippets. */
const q = (value: string, fallback: string) =>
  `'${(value.trim() || fallback).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

export const SW_PATH = '/demo-app/push-sw.js';
export const SW_SCOPE = '/demo-app/';

export const clientInitSnippet = (
  c: DemoConfig
) => `import { initNotificationClient } from 'vibe-message';

// In the browser. The public key identifies your app.
const client = initNotificationClient({
  baseUrl: ${q(toApiUrl(c.baseUrl), 'https://vibemessage.sailorlabs.in/api')},
  appId: ${q(c.appId, 'app_your_app_id')},
  publicKey: ${q(c.publicKey, 'your_public_key')},
});`;

export const permissionSnippet =
  () => `// registerDevice() asks for you. This page also asks up front
// so you can see the browser prompt on its own.
const permission = await Notification.requestPermission();
// 'granted' | 'denied' | 'default'`;

export const registerSnippet = (
  c: DemoConfig
) => `// Page visible: the push arrives here instead of the OS.
client.onMessage((n) => showToast(n.title, n.body));
// The user clicked the OS notification.
client.onBackgroundMessage((n) => openFrom(n));
// Data-only push, nothing is shown.
client.onSilentMessage((data) => sync(data));

await client.registerDevice({
  externalUserId: ${q(c.userId, 'user-123')},
  serviceWorkerPath: '${SW_PATH}',
  serviceWorkerScope: '${SW_SCOPE}',
});

// Later, on sign-out:
await client.unregisterDevice(${q(c.userId, 'user-123')});`;

const extrasLines = (e?: SendExtras) => {
  if (!e) {
    return { data: '', options: '' };
  }
  const data = e.withActions
    ? `
    actions: [
      { action: 'open', title: 'Open demo', url: '/demo-app/#send' },
      { action: 'later', title: 'Later' },
    ],`
    : '';
  const options = [
    e.topic ? `\n  topics: ['${e.topic}'],` : '',
    e.urgency !== 'normal'
      ? `\n  urgency: '${e.urgency}',${e.urgency === 'high' ? ' // skips quiet hours and the frequency cap' : ''}`
      : '',
  ].join('');
  return { data, options };
};

export const sendSnippet = (
  c: DemoConfig,
  target: SendTarget,
  title: string,
  body: string,
  extras?: SendExtras
) => `import { initServerClient } from 'vibe-message';

// On your server. The secret key never ships to the browser.
const server = initServerClient({
  baseUrl: ${q(toApiUrl(c.baseUrl), 'https://vibemessage.sailorlabs.in/api')},
  appId: ${q(c.appId, 'app_your_app_id')},
  secretKey: process.env.VIBE_SECRET_KEY,
});

await server.notification({
  notificationData: {
    title: ${q(title, target === 'self' ? 'Test Notification' : 'Notification from Another User')},
    body: ${q(body, target === 'self' ? 'This is a test notification sent to yourself!' : `${c.userId} sent you a notification!`)},
    icon: '/demo-app/icon.png',
    click_action: '/demo-app/',${extrasLines(extras).data}
  },
  externalUsers: [${q(target === 'self' ? c.userId : c.otherUserId, 'user-123')}],${extrasLines(extras).options}
});`;

export const softAskSnippet =
  () => `// SDK 1.2: a friendly banner first. The browser prompt opens only on "Allow",
// so "Not now" does not use up the one-time native prompt.
const result = await client.showSoftAsk({
  title: 'Get notifications from this demo?',
  askAgainAfterDays: 7,
});
// 'granted' | 'denied' | 'later' | 'dismissed' | 'unsupported'

// iPhone and iPad: push only works from the Home Screen.
if (client.getInstallState().needsInstallForPush) client.showInstallGuide();`;

export const preferencesSnippet = () => `// SDK 1.2: topics and pause for this browser's device.
await client.subscribeToTopic('${DEMO_TOPICS[1].topic}');
await client.unsubscribeFromTopic('${DEMO_TOPICS[2].topic}');
const topics = await client.getTopics();

await client.mute(8);  // pause for 8 hours (pushes are skipped)
await client.unmute();

client.onNotificationClick(({ action, url }) => {
  // action: the button id, or undefined for the notification itself
});

// Or the built-in widgets:
// client.mountPreferenceCenter(el, { categories: [...] });
// initNotificationClient({ ..., foregroundToasts: true });`;
