import { toApiUrl } from './config-storage';
import type { DemoConfig, SendTarget } from './types';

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

export const sendSnippet = (
  c: DemoConfig,
  target: SendTarget,
  title: string,
  body: string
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
    click_action: '/demo-app/',
  },
  externalUsers: [${q(target === 'self' ? c.userId : c.otherUserId, 'user-123')}],
});`;
