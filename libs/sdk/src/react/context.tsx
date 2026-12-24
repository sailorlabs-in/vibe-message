import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { NotificationClient } from '../index';
import type { InitOptions } from '../index';

/** Props of {@link VibeProvider}: every `initNotificationClient` option plus React extras. */
export interface VibeProviderProps extends InitOptions {
  children?: ReactNode;
  /**
   * Use an existing client instead of creating one (for apps that already call
   * `initNotificationClient`). When given, the init options are ignored.
   */
  client?: NotificationClient;
  /** Service worker passed to `login` by `usePushSubscription().subscribe`. Default `/push-sw.js`. */
  serviceWorkerPath?: string;
  /** Service worker scope passed to `login` by `usePushSubscription().subscribe`. */
  serviceWorkerScope?: string;
}

/** Value returned by {@link useVibe}. */
export interface VibeContextValue {
  /**
   * The shared client. `null` during server rendering and the first client render: the client
   * is created in an effect, so it never exists on the server.
   */
  client: NotificationClient | null;
  /** `true` once `client` is available in the browser. */
  ready: boolean;
  /** Service worker options given to the provider. */
  serviceWorkerPath?: string;
  serviceWorkerScope?: string;
  /**
   * Bumped by {@link VibeContextValue.notifyChange} after a hook changes subscription, user or
   * topics, so every hook re-reads its state.
   */
  revision: number;
  /** Tell every hook that subscription, user, permission or topics may have changed. */
  notifyChange: () => void;
}

const VibeContext = createContext<VibeContextValue | null>(null);
VibeContext.displayName = 'VibeContext';

/** Identity of the init options: a new client is made only when this changes. */
function optionsKey(options: InitOptions): string {
  return JSON.stringify([
    options.appId,
    options.publicKey,
    options.baseUrl ?? null,
    options.debug ?? null,
    options.autoSync ?? null,
    options.foregroundToasts ?? null,
  ]);
}

/**
 * Creates one `NotificationClient` for the tree below it and shares it with the `vibe-message/react`
 * hooks and components.
 *
 * SSR-safe: nothing touches `window`, `navigator` or `Notification` during render; the client is
 * created in an effect after mount and recreated only when `appId`, `publicKey`, `baseUrl`,
 * `debug`, `autoSync` or `foregroundToasts` change.
 *
 * @example
 * ```tsx
 * <VibeProvider appId="app_123" publicKey="pk_..." serviceWorkerPath="/push-sw.js">
 *   <App />
 * </VibeProvider>
 * ```
 */
export function VibeProvider(props: VibeProviderProps) {
  const {
    children,
    client: externalClient,
    serviceWorkerPath,
    serviceWorkerScope,
    ...initOptions
  } = props;
  const key = optionsKey(initOptions);
  const latestOptions = useRef<InitOptions>(initOptions);
  latestOptions.current = initOptions;

  const ownClientRef = useRef<OwnClient | null>(null);
  const [ownClient, setOwnClient] = useState<NotificationClient | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (externalClient) {
      return undefined;
    }
    let entry = ownClientRef.current;
    if (!entry || entry.key !== key) {
      if (entry) {
        releaseClient(entry);
      }
      entry = { key, client: new NotificationClient(latestOptions.current) };
      ownClientRef.current = entry;
    }
    if (entry.disposeTimer !== undefined) {
      // StrictMode remount right after its probe unmount: keep the same client.
      clearTimeout(entry.disposeTimer);
      entry.disposeTimer = undefined;
    }
    setOwnClient(entry.client);
    const mounted = entry;
    return () => {
      // Dispose on the next tick, so StrictMode's unmount/remount probe reuses this client
      // instead of leaving a second one (and its message listener) behind.
      mounted.disposeTimer = setTimeout(() => {
        if (ownClientRef.current === mounted) {
          ownClientRef.current = null;
        }
        releaseClient(mounted);
      }, 0);
    };
  }, [key, externalClient]);

  const notifyChange = useCallback(() => setRevision((r) => r + 1), []);
  const client = externalClient ?? ownClient;

  const value = useMemo<VibeContextValue>(
    () => ({
      client,
      ready: client !== null,
      serviceWorkerPath,
      serviceWorkerScope,
      revision,
      notifyChange,
    }),
    [client, serviceWorkerPath, serviceWorkerScope, revision, notifyChange]
  );

  return <VibeContext.Provider value={value}>{children}</VibeContext.Provider>;
}

interface OwnClient {
  key: string;
  client: NotificationClient;
  disposeTimer?: ReturnType<typeof setTimeout>;
  released?: boolean;
}

/** Calls `destroy()` once, when the client version offers it (older clients have nothing to release). */
function releaseClient(entry: OwnClient): void {
  if (entry.disposeTimer !== undefined) {
    clearTimeout(entry.disposeTimer);
    entry.disposeTimer = undefined;
  }
  if (entry.released) {
    return;
  }
  entry.released = true;
  const disposable = entry.client as unknown as { destroy?: () => void };
  if (typeof disposable.destroy === 'function') {
    disposable.destroy();
  }
}

/**
 * Returns the provider's state: `{ client, ready, revision, notifyChange, ... }`.
 * `client` is `null` on the server and until the provider has mounted.
 *
 * @throws Error when called outside a {@link VibeProvider}.
 */
export function useVibe(): VibeContextValue {
  const value = useContext(VibeContext);
  if (!value) {
    throw new Error(
      '[vibe-message] useVibe() and the vibe-message/react hooks must be used inside <VibeProvider appId="..." publicKey="...">. ' +
        'Wrap your app (or the part that uses push) in <VibeProvider>.'
    );
  }
  return value;
}
