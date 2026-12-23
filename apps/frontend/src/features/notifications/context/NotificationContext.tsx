import type { ReactNode } from 'react';
import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { initNotificationClient } from 'vibe-message';
import toast from 'react-hot-toast';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { fetchApps } from '@/store/slices/appsSlice';
import { api } from '@/utils/api';
import { API_BASE_URL } from '@/constants/config';
import { RiCloseLine } from '@remixicon/react';
import { NotificationCard } from '@/components/ui/NotificationCard';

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
  const dispatch = useAppDispatch();
  const { user, token } = useAppSelector((state) => state.auth);
  const { apps } = useAppSelector((state) => state.apps);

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

  // Fetch apps when user logs in
  useEffect(() => {
    if (user && (apps?.length ?? 0) === 0) {
      dispatch(fetchApps());
    }
  }, [user, apps?.length, dispatch]);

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
    try {
      const response = await api.get('/apps/system/public');
      const data = response.data;
      if (data.success) {
        appId = data.data.public_app_id;
        publicKey = data.data.public_key;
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
        const client = initNotificationClient({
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
              <div
                className={`pointer-events-auto w-[22rem] max-w-[calc(100vw-2rem)] ${t.visible ? 'opacity-100' : 'opacity-0'} transition-opacity duration-200`}
              >
                <NotificationCard
                  title={payload.title || 'New notification'}
                  body={payload.body}
                  icon={payload.icon}
                  appName="Vibe Message"
                  time="now"
                  unread
                  trailing={
                    <button
                      type="button"
                      aria-label="Dismiss"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        toast.remove(t.id);
                      }}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-control text-ink-muted hover:bg-raised hover:text-ink"
                    >
                      <RiCloseLine size={18} />
                    </button>
                  }
                />
              </div>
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
  }, [user, apps?.length]);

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

  // Auto-initialize when permission is granted and user is logged in
  useEffect(() => {
    if (
      user &&
      permissionStatus === 'granted' &&
      !initializedRef.current &&
      ((apps?.length ?? 0) > 0 || token)
    ) {
      initializedRef.current = true;
      initializeNotifications();
    }
  }, [user, permissionStatus, apps?.length, token]);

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
