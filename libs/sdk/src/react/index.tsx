/**
 * `vibe-message/react`: React bindings for the vibe-message web push SDK.
 *
 * React (17+) is an optional peer dependency used only by this entry; `import 'vibe-message'`
 * never loads React. The client comes from the core package, so the provider shares one
 * `NotificationClient` with any code that imports `vibe-message` directly.
 *
 * @example
 * ```tsx
 * import { VibeProvider, usePushSubscription } from 'vibe-message/react';
 *
 * <VibeProvider appId="app_123" publicKey="pk_..."><App /></VibeProvider>
 * ```
 */
export { VibeProvider, useVibe } from './context';
export type { VibeContextValue, VibeProviderProps } from './context';
export {
  useForegroundMessage,
  useNotificationClick,
  usePushPermission,
  usePushSubscription,
  useTopics,
} from './hooks';
export type { PushPermissionResult, PushSubscriptionResult, TopicsResult } from './hooks';
export { VibeInbox, VibePreferenceCenter, VibeSoftAsk } from './components';
export type {
  VibeInboxProps,
  VibePreferenceCenterProps,
  VibeSoftAskProps,
  WidgetHostProps,
} from './components';
