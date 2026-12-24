/**
 * Framework-free UI widgets (plain DOM, inline styles, no dependencies).
 * CONTRACT STUBS: implemented by the SDK-UI agent. `NotificationClient` delegates to these.
 */
import type { NotificationClient } from '../client';
import type {
  InboxWidgetOptions,
  InstallGuideOptions,
  InstallState,
  NotificationPayload,
  PreferenceCenterOptions,
  SoftAskOptions,
  SoftAskResult,
  ToastOptions,
  Unmount,
} from '../types';

/** Pre-permission banner; resolves with what the user chose. Never shown when permission is not 'default' or inside the "ask again" window. */
export async function showSoftAsk(
  _client: NotificationClient,
  _options: SoftAskOptions = {}
): Promise<SoftAskResult> {
  return 'unsupported';
}

/** Topic checkboxes + optional pause buttons rendered into `container`. */
export function mountPreferenceCenter(
  _client: NotificationClient,
  _container: HTMLElement,
  _options: PreferenceCenterOptions
): Unmount {
  return () => undefined;
}

/** Bell button with unread badge and a dropdown list of inbox items. */
export function mountInbox(
  _client: NotificationClient,
  _container: HTMLElement,
  _options: InboxWidgetOptions
): Unmount {
  return () => undefined;
}

/** In-page toast for a foreground push. */
export function showForegroundToast(
  _payload: NotificationPayload,
  _options: ToastOptions = {},
  _onClick?: () => void
): void {
  return undefined;
}

/** Platform / installed-app detection (iOS needs "Add to Home Screen" for push). */
export function getInstallState(): InstallState {
  return { platform: 'other', standalone: false, needsInstallForPush: false };
}

/** Step-by-step "Add to Home Screen" overlay for iOS Safari. No-op elsewhere. */
export function showInstallGuide(_options: InstallGuideOptions = {}): Unmount {
  return () => undefined;
}
