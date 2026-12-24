/**
 * Framework-free UI widgets (plain DOM, one injected stylesheet, no dependencies, SSR-safe).
 * `NotificationClient` delegates to these.
 *
 * - showSoftAsk: pre-permission banner; resolves with what the user chose. Never shown when
 *   permission is not 'default' or inside the "ask again" window.
 * - mountPreferenceCenter: topic toggles + optional pause buttons rendered into a container.
 * - mountInbox: bell button with unread badge and a popover list of inbox items.
 * - showForegroundToast: in-page toast for a foreground push.
 * - getInstallState / showInstallGuide: iOS needs "Add to Home Screen" for push.
 */
export { showSoftAsk } from './soft-ask';
export { mountPreferenceCenter } from './preference-center';
export { mountInbox } from './inbox';
export { showForegroundToast } from './toast';
export { getInstallState, showInstallGuide } from './install';
export { injectStyles } from './styles';
