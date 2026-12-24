/** What the client remembers about this browser between page loads (per app). */
export interface StoredDeviceState {
  externalUserId: string;
  endpoint?: string;
}

const storageKey = (appId: string): string => `vibe-message:${appId}`;

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    // Access can throw (Safari private mode, sandboxed iframes, blocked cookies).
    return null;
  }
}

export function readDeviceState(appId: string): StoredDeviceState | null {
  const storage = getStorage();
  if (!storage) {
    return null;
  }
  try {
    const raw = storage.getItem(storageKey(appId));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.externalUserId !== 'string') {
      return null;
    }
    return {
      externalUserId: parsed.externalUserId,
      endpoint: typeof parsed.endpoint === 'string' ? parsed.endpoint : undefined,
    };
  } catch {
    return null;
  }
}

export function writeDeviceState(appId: string, state: StoredDeviceState): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(storageKey(appId), JSON.stringify(state));
  } catch {
    // Quota or access errors: the in-memory copy in the client still works for this page.
  }
}

export function clearDeviceState(appId: string): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(storageKey(appId));
  } catch {
    // Ignore: nothing else to do.
  }
}
