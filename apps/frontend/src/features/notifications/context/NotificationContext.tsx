import type { ReactNode } from 'react';
import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { initNotificationClient } from 'vibe-message';
import toast from 'react-hot-toast';
import { useAppSelector } from '@/store/store';
import { useLazyGetInternalAppCredentialsQuery } from '@/store/api';
import { API_BASE_URL } from '@/constants/config';
import { beforeSignOut } from '@/utils/session';
import { PushToast } from '../components/PushToast';

const NOTIFICATION_STORAGE_KEY = 'admin-notification-registered';

type NotificationPermission = 'default' | 'denied' | 'granted';

interface NotificationContextType {
  permissionStatus: NotificationPermission;
  isRegistered: boolean;
  requestPermission: () => Promise<void>;
  initializeNotifications: () => Promise<void>;
  unregisterNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [permissionStatus, setPermissionStatus] = useState<NotificationPermission>('default');
  const [isRegistered, setIsRegistered] = useState(false);
  const initializingRef = useRef(false);
  const initializedRef = useRef(false);
  const clientRef = useRef<any>(null);
  const { user } = useAppSelector((state) => state.auth);
  // Public credentials of the internal "Admin Panel Notifications" app (long RTK Query cache).
  const [loadInternalAppCredentials] = useLazyGetInternalAppCredentialsQuery();

  // Load registration state from localStorage on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(NOTIFICATION_STORAGE_KEY);
      if (stored === 'true') {
        setIsRegistered(true);
      }
    }
  }, []);

  // Update permission status on mount and when it changes
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        if ('Notification' in window && Notification.permission) {
          setPermissionStatus(Notification.permission);
        } else {
          setPermissionStatus('denied');
        }
      } catch {
        console.warn('Notification.permission is not supported on this device/browser');
        setPermissionStatus('denied'); // Default to denied if API throws
      }
    } else {
      setPermissionStatus('denied'); // Fallback for unsupported browsers (like some iOS webviews)
    }
  }, []);

  const initializeNotifications = useCallback(async () => {
    if (!user || initializingRef.current) {
      return;
    }

    // Safety check for Apple devices/unsupported browsers
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    ) {
      console.warn(
        'Push notifications are not supported on this device/browser. Aborting initialization.'
      );
      return;
    }

    initializingRef.current = true;
    console.log('[NotificationContext] Initializing notifications...');

    let appId = import.meta.env.VITE_ADMIN_APP_ID || 'app_I4vqEF2J7T3AG4n3';
    let publicKey =
      import.meta.env.VITE_ADMIN_PUBLIC_KEY ||
      'sk_CxGjzk_My2wSWx6m_4gGMFRcd1SpBGZXzRZ-Pny8Annevi2vQxNJf5iKLbDHZP3T';

    // Always fetch system app credentials for admin panel notifications
    // (served from the RTK Query cache when it is fresh).
    try {
      const credentials = await loadInternalAppCredentials(undefined, true).unwrap();
      if (credentials?.public_app_id && credentials?.public_key) {
        appId = credentials.public_app_id;
        publicKey = credentials.public_key;
      }
    } catch (error) {
      console.error('Failed to fetch system app credentials:', error);
      initializingRef.current = false;
      return;
    }

    if (appId && publicKey) {
      try {
        // --- COMMENTED OUT CURRENT CODE FOR TESTING ---
        /*
        const client = initNotificationClient({
          baseUrl: API_BASE_URL,
          appId: appId,
          publicKey: publicKey,
        });

        // Store client in ref for later use (unregister)
        clientRef.current = client;
        */

        // --- EXTERNAL SDK USAGE EXAMPLE ---
        // If you were integrating this SDK in a separate 3rd-party React frontend,
        // you would completely omit the `baseUrl`. The SDK defaults to production automatically:

        // import { initNotificationClient } from "vibe-message";
        // One client per page: every client adds its own service-worker listener, so a
        // second one would show each foreground push twice.
        const client =
          clientRef.current ??
          initNotificationClient({
            baseUrl: API_BASE_URL,
            appId: appId, // Real keys passed here for testing
            publicKey: publicKey,
          });
        clientRef.current = client;

        // ------------------------------------

        // Register callbacks
        client.onMessage((payload: any) => {
          toast.custom(
            (t) => (
              <PushToast
                toastId={t.id}
                visible={t.visible}
                title={payload.title || 'New notification'}
                body={payload.body}
                icon={payload.icon}
              />
            ),
            {
              duration: 5000,
              position: 'top-right',
            }
          );
        });

        client.onBackgroundMessage((payload: any) => {
          console.log('Background notification clicked:', payload);
        });

        client.onSilentMessage((data: any) => {
          console.log('Silent notification received:', data);
        });

        // Register device
        await client.registerDevice({
          externalUserId: user.email,
          serviceWorkerPath: '/push-sw.js',
        });

        setIsRegistered(true);
        if (typeof window !== 'undefined' && 'Notification' in window) {
          try {
            setPermissionStatus(Notification.permission);
          } catch {
            console.log('no notification permission aloud');
          }
        }

        // Save registration state to localStorage
        if (typeof window !== 'undefined') {
          localStorage.setItem(NOTIFICATION_STORAGE_KEY, 'true');
        }

        console.log('[NotificationContext] Notifications enabled for admin panel');
        toast.success('Notifications enabled!');
      } catch (error: any) {
        console.error('Failed to initialize notification client:', error);
        console.error('Error name:', error?.name, 'Message:', error?.message);

        // Ensure we mark it as failed so we don't end up in infinite loop if registration fails
        setIsRegistered(true); // Setting this to true prevents the effect from constantly triggering it over and over

        if (typeof window !== 'undefined') {
          try {
            if ('Notification' in window && Notification.permission) {
              setPermissionStatus(Notification.permission);
            }
          } catch {
            console.log('notification error');
          }
        }

        // Suppress toast for expected/known error cases
        const msg = error?.message || '';
        const isPermissionDenied = msg === 'Notification permission denied';
        const isAbort = error?.name === 'AbortError'; // Safari SW registration on HTTP
        const isSecurity = error?.name === 'SecurityError'; // Non-HTTPS on Safari
        const isSwFetchError = msg.includes('unknown error occurred when fetching the script'); // Transient browser SW cache issue

        if (!isPermissionDenied && !isAbort && !isSecurity && !isSwFetchError) {
          toast.error('Failed to enable notifications');
        }
      }
    }

    initializingRef.current = false;
  }, [user, loadInternalAppCredentials]);

  const unregisterNotifications = useCallback(async () => {
    if (!clientRef.current || !user) {
      return;
    }

    try {
      console.log('[NotificationContext] Unregistering device...');
      await clientRef.current.unregisterDevice(user.email);

      setIsRegistered(false);
      clientRef.current = null;

      // Remove from localStorage
      if (typeof window !== 'undefined') {
        localStorage.removeItem(NOTIFICATION_STORAGE_KEY);
      }

      console.log('[NotificationContext] Device unregistered successfully');
    } catch (error: any) {
      console.error('Failed to unregister device:', error);
    }
  }, [user]);

  // Signing out removes this browser from the account's notifications, so the next person
  // who signs in here does not also receive them. Runs before the session cookies are cleared.
  useEffect(() => {
    if (!user) {
      return;
    }
    const email = user.email;
    return beforeSignOut(async () => {
      const client = clientRef.current;
      if (!client) {
        return;
      }
      try {
        await client.unregisterDevice(email);
      } catch (error) {
        console.error('Failed to unregister device on sign out:', error);
      }
      clientRef.current = null;
      if (typeof window !== 'undefined') {
        localStorage.removeItem(NOTIFICATION_STORAGE_KEY);
      }
    });
  }, [user]);

  // After a sign-out, the next sign-in in this tab registers again.
  const hadUserRef = useRef(false);
  useEffect(() => {
    if (user) {
      hadUserRef.current = true;
    } else if (hadUserRef.current) {
      hadUserRef.current = false;
      initializedRef.current = false;
      setIsRegistered(false);
    }
  }, [user]);

  // Auto-initialize when permission is granted and user is logged in
  useEffect(() => {
    if (user && permissionStatus === 'granted' && !initializedRef.current) {
      initializedRef.current = true;
      initializeNotifications();
    }
  }, [user, permissionStatus, initializeNotifications]);

  const requestPermission = useCallback(async () => {
    try {
      if (typeof window === 'undefined' || !('Notification' in window)) {
        toast.error('Push notifications are not supported on this device.');
        setPermissionStatus('denied');
        return;
      }

      const permission = await Notification.requestPermission();
      setPermissionStatus(permission);

      if (permission === 'granted') {
        await initializeNotifications();
      } else {
        toast.error('Notification permission denied');
      }
    } catch (error) {
      console.error('Failed to request permission:', error);
      toast.error('Failed to request permission');
      setPermissionStatus('denied');
    }
  }, [initializeNotifications]);

  return (
    <NotificationContext.Provider
      value={{
        permissionStatus,
        isRegistered,
        requestPermission,
        initializeNotifications,
        unregisterNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};
