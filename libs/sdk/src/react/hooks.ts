import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  MessageCallback,
  NotificationClickCallback,
  NotificationClient,
  PermissionState,
  RegisterDeviceOptions,
} from '../index';
import { useVibe } from './context';

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Browser permission without assuming the client already has `getPermissionState`. */
function readPermission(client: NotificationClient | null): PermissionState {
  if (client && typeof client.getPermissionState === 'function') {
    return client.getPermissionState();
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as PermissionState;
}

function toError(err: unknown): Error {
  return err instanceof Error ? err : new Error(String(err));
}

/** Keeps the newest value in a ref so effects can call the latest callback without re-subscribing. */
function useLatest<T>(value: T) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}

/** Calls the returned unsubscribe function when there is one (older clients return nothing). */
function callUnsubscribe(off: unknown): void {
  if (typeof off === 'function') {
    off();
  }
}

// ─── usePushPermission ───────────────────────────────────────────────────────

/** Result of {@link usePushPermission}. */
export interface PushPermissionResult {
  /**
   * `'granted' | 'denied' | 'default' | 'unsupported'`. Reads `'default'` on the server and before
   * mount (check `ready`), then follows the browser, including changes made in site settings.
   */
  state: PermissionState;
  /** `true` once the state was read in the browser. */
  ready: boolean;
  /**
   * Shows the browser's permission prompt (call it from a click handler) and resolves with the
   * new state. Does not register the device: use `usePushSubscription().subscribe` for that.
   */
  request: () => Promise<PermissionState>;
}

/**
 * Notification permission of this browser.
 *
 * @example
 * ```tsx
 * const { state, request } = usePushPermission();
 * if (state === 'default') return <button onClick={request}>Enable notifications</button>;
 * ```
 */
export function usePushPermission(): PushPermissionResult {
  const { client, ready, revision, notifyChange } = useVibe();
  const [state, setState] = useState<PermissionState>('default');

  useEffect(() => {
    if (!ready) {
      return undefined;
    }
    setState(readPermission(client));

    // Live updates when the user changes the permission in the browser UI.
    let status: PermissionStatus | null = null;
    let cancelled = false;
    const onChange = () => setState(readPermission(client));
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'notifications' as PermissionName })
        .then((s) => {
          if (cancelled) {
            return;
          }
          status = s;
          s.addEventListener('change', onChange);
        })
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
      status?.removeEventListener('change', onChange);
    };
  }, [client, ready, revision]);

  const request = useCallback(async (): Promise<PermissionState> => {
    let result: PermissionState;
    if (client) {
      result = await client.requestPermission();
    } else if (typeof window === 'undefined' || !('Notification' in window)) {
      result = 'unsupported';
    } else {
      result = (await Notification.requestPermission()) as PermissionState;
    }
    setState(result);
    notifyChange();
    return result;
  }, [client, notifyChange]);

  return { state, ready, request };
}

// ─── usePushSubscription ────────────────────────────────────────────────────

/** Result of {@link usePushSubscription}. */
export interface PushSubscriptionResult {
  /** This browser has a push subscription registered for a user of this app. */
  subscribed: boolean;
  /** User this browser is registered for (`login`/`registerDevice`), or `null`. */
  externalUserId: string | null;
  /**
   * Asks for permission if needed, subscribes and registers this browser for `externalUserId`
   * (`client.login`: a previously stored different user is unregistered first).
   */
  subscribe: (
    externalUserId: string,
    options?: Omit<RegisterDeviceOptions, 'externalUserId'>
  ) => Promise<void>;
  /** Unregisters this browser for the stored user (`client.logout`). */
  unsubscribe: () => Promise<void>;
  /** `true` while reading the state or while `subscribe`/`unsubscribe` runs. */
  loading: boolean;
  /** Last error from reading, `subscribe` or `unsubscribe`; cleared on the next call. */
  error: Error | null;
}

/** Reads whether the browser currently holds a push subscription. */
async function hasPushSubscription(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  const registrations = await navigator.serviceWorker.getRegistrations();
  for (const registration of registrations) {
    if (registration.pushManager && (await registration.pushManager.getSubscription())) {
      return true;
    }
  }
  return false;
}

/**
 * Push subscription of this browser and the user it is registered for.
 *
 * @example
 * ```tsx
 * const { subscribed, subscribe, unsubscribe, loading } = usePushSubscription();
 * <button disabled={loading} onClick={() => (subscribed ? unsubscribe() : subscribe(user.id))}>
 *   {subscribed ? 'Turn off' : 'Turn on'} notifications
 * </button>
 * ```
 */
export function usePushSubscription(): PushSubscriptionResult {
  const { client, ready, revision, notifyChange, serviceWorkerPath, serviceWorkerScope } =
    useVibe();
  const [subscribed, setSubscribed] = useState(false);
  const [externalUserId, setExternalUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!ready || !client) {
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    const userId = client.getExternalUserId() ?? null;
    const permission = readPermission(client);
    const read =
      permission === 'granted' && userId ? hasPushSubscription() : Promise.resolve(false);
    read
      .then((hasSubscription) => {
        if (cancelled) {
          return;
        }
        setExternalUserId(userId);
        setSubscribed(hasSubscription);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(toError(err));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [client, ready, revision]);

  const subscribe = useCallback<PushSubscriptionResult['subscribe']>(
    async (userId, options) => {
      if (!client) {
        throw new Error(
          '[vibe-message] The client is not ready yet (still server-side or mounting).'
        );
      }
      setLoading(true);
      setError(null);
      try {
        await client.login(userId, {
          serviceWorkerPath,
          serviceWorkerScope,
          ...options,
        });
      } catch (err) {
        setError(toError(err));
        throw err;
      } finally {
        setLoading(false);
        notifyChange();
      }
    },
    [client, notifyChange, serviceWorkerPath, serviceWorkerScope]
  );

  const unsubscribe = useCallback(async () => {
    if (!client) {
      throw new Error(
        '[vibe-message] The client is not ready yet (still server-side or mounting).'
      );
    }
    setLoading(true);
    setError(null);
    try {
      await client.logout();
    } catch (err) {
      setError(toError(err));
      throw err;
    } finally {
      setLoading(false);
      notifyChange();
    }
  }, [client, notifyChange]);

  return { subscribed, externalUserId, subscribe, unsubscribe, loading, error };
}

// ─── useTopics ─────────────────────────────────────────────────────────────────

/** Result of {@link useTopics}. */
export interface TopicsResult {
  /** Topics this device (or, without a subscription endpoint, the user) is subscribed to, sorted. */
  topics: string[];
  /** Subscribe to one or more topics; resolves with the resulting topics. */
  subscribe: (topic: string | string[]) => Promise<string[]>;
  /** Unsubscribe from one or more topics; resolves with the resulting topics. */
  unsubscribe: (topic: string | string[]) => Promise<string[]>;
  /** Re-read the topics from the gateway. */
  refresh: () => Promise<string[]>;
  /** `true` while loading or changing topics. */
  loading: boolean;
  /** Last error; cleared on the next call. Reading needs a registered user (`subscribe`/`login`). */
  error: Error | null;
}

/**
 * Topic subscriptions of the registered user's device. Topics are read once the client knows a
 * user (after `login`/`registerDevice`, or from storage) and re-read when the subscription changes.
 */
export function useTopics(): TopicsResult {
  const { client, ready, revision } = useVibe();
  const [topics, setTopics] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const requestId = useRef(0);

  const run = useCallback(
    async (action: (c: NotificationClient) => Promise<string[]>): Promise<string[]> => {
      if (!client) {
        throw new Error(
          '[vibe-message] The client is not ready yet (still server-side or mounting).'
        );
      }
      const id = ++requestId.current;
      setLoading(true);
      setError(null);
      try {
        const result = await action(client);
        if (id === requestId.current) {
          setTopics(result);
        }
        return result;
      } catch (err) {
        if (id === requestId.current) {
          setError(toError(err));
        }
        throw err;
      } finally {
        if (id === requestId.current) {
          setLoading(false);
        }
      }
    },
    [client]
  );

  useEffect(() => {
    if (!ready || !client) {
      return;
    }
    if (!client.getExternalUserId()) {
      requestId.current++;
      setTopics([]);
      setLoading(false);
      return;
    }
    run((c) => c.getTopics()).catch(() => undefined);
  }, [client, ready, revision, run]);

  const subscribe = useCallback(
    (topic: string | string[]) => run((c) => c.subscribeToTopic(topic)),
    [run]
  );
  const unsubscribe = useCallback(
    (topic: string | string[]) => run((c) => c.unsubscribeFromTopic(topic)),
    [run]
  );
  const refresh = useCallback(() => run((c) => c.getTopics()), [run]);

  return { topics, subscribe, unsubscribe, refresh, loading, error };
}

// ─── Message hooks ──────────────────────────────────────────────────────────

/**
 * Runs `callback` when the user clicks a notification (or one of its action buttons) of this app.
 * Needs the 1.2 service worker (`npx vibe-message init`). The latest callback is always used;
 * the listener is removed on unmount.
 */
export function useNotificationClick(callback: NotificationClickCallback): void {
  const { client } = useVibe();
  const latest = useLatest(callback);

  useEffect(() => {
    if (!client) {
      return undefined;
    }
    let active = true;
    const off = client.onNotificationClick((event) => {
      if (active) {
        latest.current(event);
      }
    });
    return () => {
      active = false;
      callUnsubscribe(off);
    };
  }, [client, latest]);
}

/**
 * Runs `callback` for every push that arrives while this page is visible
 * (`addMessageListener('foreground')`, so it never replaces your own `onMessage`).
 * The latest callback is always used; the listener is removed on unmount.
 */
export function useForegroundMessage(callback: MessageCallback): void {
  const { client } = useVibe();
  const latest = useLatest(callback);

  useEffect(() => {
    if (!client) {
      return undefined;
    }
    let active = true;
    // addMessageListener never replaces the app's own onMessage callback.
    const off: unknown = client.addMessageListener('foreground', (payload) => {
      if (active) {
        latest.current(payload);
      }
    });
    return () => {
      // Clients that return no unsubscribe function keep the wrapper, but it stays inert.
      active = false;
      callUnsubscribe(off);
    };
  }, [client, latest]);
}
