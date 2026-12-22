/** A key is a placeholder when it is empty, elided ("...") or too short to be real. */
export const isDummyVapidKey = (key: string | undefined): boolean =>
  !key || key.includes('...') || key.length < 30;

/** Human-readable push platform derived from a subscription's endpoint host. */
export const getDevicePlatform = (subscriptionJson: string): string => {
  try {
    const sub = JSON.parse(subscriptionJson) as { endpoint?: string };
    const endpoint = sub.endpoint || '';
    if (endpoint.includes('fcm.googleapis.com') || endpoint.includes('android.googleapis.com')) {
      return 'Chrome/Android';
    }
    if (endpoint.includes('apple.com') || endpoint.includes('push.apple.com')) {
      return 'Safari';
    }
    if (endpoint.includes('mozilla.com') || endpoint.includes('mozilla.org')) {
      return 'Firefox';
    }
    if (endpoint.includes('windows.com') || endpoint.includes('microsoft.com')) {
      return 'Edge/Windows';
    }
    return 'Web Push';
  } catch {
    return 'Web Push';
  }
};
