import type { ReactNode } from 'react';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  initNotificationClient,
  isSupported,
  type InitOptions,
  type NotificationClient,
  type PermissionState,
} from 'vibe-message';
import toast from 'react-hot-toast';
import { useAppSelector } from '@/store/store';
import { useGetInternalAppCredentialsQuery } from '@/store/api';
import { API_BASE_URL } from '@/constants/config';
import { beforeSignOut } from '@/utils/session';

const SERVICE_WORKER_PATH = '/push-sw.js';
/** Emails that turned notifications off in this browser, so a reload does not turn them on again. */
const optOutKey = (email: string) => `vm-push-off:${email}`;

const readPermission = (): PermissionState =>
  isSupported() ? (Notification.permission as PermissionState) : 'unsupported';

interface NotificationContextType {
  /** The SDK client of the internal notifications app; null while signed out or loading. */
  client: NotificationClient | null;
  /** Options `client` was made with (`VibeProvider` wants them next to an existing client). */
  options: InitOptions | null;
  /** Lets this browser read the signed-in user's inbox. */
  userHash: string | null;
  permissionStatus: PermissionState;
  isRegistered: boolean;
  /** Asks for permission, then registers this browser. Call it from a click. */
  requestPermission: () => Promise<void>;
  /** Registers this browser for the signed-in user; permission must be granted already. */
  registerBrowser: () => Promise<void>;
  /** Re-reads the browser permission after something else (the soft ask) changed it. */
  refreshPermission: () => void;
  /** Turns notifications off in this browser. Resolves to false when it failed. */
  unregisterBrowser: () => Promise<boolean>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

/**
 * Registers the signed-in user's browser on the internal "Admin Panel Notifications" app
 * (external user id = email) and shares the SDK client with the inbox bell and the settings.
 */
export const NotificationProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const email = useAppSelector((state) => state.auth.user?.email) ?? null;
  // `currentData`: never the previous account's hash while the new one loads.
  const { currentData } = useGetInternalAppCredentialsQuery(undefined, { skip: !email });
  const credentials = email ? currentData : undefined;
  const appId = credentials?.public_app_id;
  const publicKey = credentials?.public_key;

  const options = useMemo<InitOptions | null>(
    () =>
      appId && publicKey
        ? {
            baseUrl: API_BASE_URL,
            appId,
            publicKey,
            // Reports clicks and opens the alert's page.
            foregroundToasts: { position: 'top-right' },
          }
        : null,
    [appId, publicKey]
  );

  const [client, setClient] = useState<NotificationClient | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<PermissionState>(readPermission);
  const [isRegistered, setIsRegistered] = useState(false);

  // One client per page: each one listens to the service worker, so a leftover client would
  // show every foreground push twice.
  useEffect(() => {
    if (!options) {
      return;
    }
    const next = initNotificationClient(options);
    setClient(next);
    return () => {
      next.destroy();
      setClient(null);
    };
  }, [options]);

  const refreshPermission = useCallback(() => setPermissionStatus(readPermission()), []);

  const register = useCallback(async () => {
    if (!client || !email) {
      throw new Error('Notifications are still loading');
    }
    // login() also removes another account that was left registered in this browser.
    await client.login(email, { serviceWorkerPath: SERVICE_WORKER_PATH });
    localStorage.removeItem(optOutKey(email));
    setIsRegistered(true);
  }, [client, email]);

  const registerBrowser = useCallback(async () => {
    try {
      await register();
      toast.success('Notifications enabled');
    } catch (error) {
      console.error('Failed to register this browser for notifications:', error);
      toast.error('Failed to enable notifications');
    } finally {
      refreshPermission();
    }
  }, [register, refreshPermission]);

  const requestPermission = useCallback(async () => {
    if (!client) {
      toast.error('Notifications are still loading. Try again in a moment.');
      return;
    }
    const permission = await client.requestPermission();
    setPermissionStatus(permission);
    if (permission === 'granted') {
      await registerBrowser();
    } else {
      toast.error('Notification permission denied');
    }
  }, [client, registerBrowser]);

  const unregisterBrowser = useCallback(async () => {
    if (!client || !email) {
      return false;
    }
    try {
      await client.unregisterDevice(email);
      localStorage.setItem(optOutKey(email), '1');
      setIsRegistered(false);
      return true;
    } catch (error) {
      console.error('Failed to unregister this browser:', error);
      toast.error('Failed to turn off notifications');
      return false;
    }
  }, [client, email]);

  // Permission was granted before: register quietly on every load, which keeps the service
  // worker, timezone and subscription current. Tried once per client and user.
  const autoRegistered = useRef<{ client: NotificationClient; email: string } | null>(null);
  useEffect(() => {
    if (!client || !email || readPermission() !== 'granted') {
      return;
    }
    const last = autoRegistered.current;
    if (
      (last?.client === client && last.email === email) ||
      localStorage.getItem(optOutKey(email))
    ) {
      return;
    }
    autoRegistered.current = { client, email };
    register().catch((error) =>
      console.error('Failed to register this browser for notifications:', error)
    );
  }, [client, email, register]);

  // Signing out removes this browser from the account's notifications, so the next person
  // who signs in here does not also receive them. Runs before the session cookies are cleared.
  useEffect(() => {
    if (!client) {
      return;
    }
    return beforeSignOut(() => client.logout());
  }, [client]);

  useEffect(() => {
    if (!email) {
      setIsRegistered(false);
    }
  }, [email]);

  const userHash = credentials?.user_hash ?? null;
  const value = useMemo(
    () => ({
      client,
      options,
      userHash,
      permissionStatus,
      isRegistered,
      requestPermission,
      registerBrowser,
      refreshPermission,
      unregisterBrowser,
    }),
    [
      client,
      options,
      userHash,
      permissionStatus,
      isRegistered,
      requestPermission,
      registerBrowser,
      refreshPermission,
      unregisterBrowser,
    ]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
};

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};
