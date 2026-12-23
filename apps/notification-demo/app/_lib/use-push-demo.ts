'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { initNotificationClient, initServerClient, type NotificationClient } from 'vibe-message';
import {
  DEFAULT_BASE_URL,
  DEFAULT_OTHER_USER_ID,
  generateUserId,
  loadConfig,
  saveConfig,
  toApiUrl,
} from './config-storage';
import { SW_PATH, SW_SCOPE } from './snippets';
import type {
  BrowserSupport,
  ConfigField,
  DemoConfig,
  DeviceInfo,
  LogEntry,
  LogLevel,
  PermissionState,
  ReceivedMessage,
  ReceivedVia,
  SendResult,
  SendTarget,
  StepErrors,
  StepKey,
} from './types';

interface IncomingPayload {
  title?: string;
  body?: string;
  icon?: string;
}

const EMPTY_CONFIG: DemoConfig = {
  baseUrl: DEFAULT_BASE_URL,
  appId: '',
  publicKey: '',
  secretKey: '',
  userId: '',
  otherUserId: DEFAULT_OTHER_USER_ID,
};

/** A push sent to this browser is matched to its arrival for this long. */
const LATENCY_WINDOW_MS = 60_000;

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error ?? 'Unknown error');

async function findDemoRegistration() {
  if (!('serviceWorker' in navigator)) {
    return undefined;
  }
  const registrations = await navigator.serviceWorker.getRegistrations();
  return registrations.find((r) => r.scope.includes(SW_SCOPE));
}

/**
 * All demo state and every SDK call. The UI components only read from this and call its
 * actions. The SDK calls and arguments are the ones a real integration makes.
 */
export interface UsePushDemoOptions {
  /** Called when a push arrives while this page is visible (the SDK's onMessage). */
  onForegroundMessage?: (message: ReceivedMessage) => void;
}

export function usePushDemo({ onForegroundMessage }: UsePushDemoOptions = {}) {
  const [config, setConfig] = useState<DemoConfig>(EMPTY_CONFIG);
  const [savedConfig, setSavedConfig] = useState<DemoConfig | null>(null);
  const [support, setSupport] = useState<BrowserSupport | null>(null);
  const [permission, setPermission] = useState<PermissionState>('checking');
  const [client, setClient] = useState<NotificationClient | null>(null);
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [earlierEndpoint, setEarlierEndpoint] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);
  const [unregistering, setUnregistering] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [requestingPermission, setRequestingPermission] = useState(false);
  const [sending, setSending] = useState<SendTarget | null>(null);
  const [lastSend, setLastSend] = useState<SendResult | null>(null);
  const [errors, setErrors] = useState<StepErrors>({});
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [inbox, setInbox] = useState<ReceivedMessage[]>([]);

  const seq = useRef(0);
  const onForegroundRef = useRef(onForegroundMessage);
  useEffect(() => {
    onForegroundRef.current = onForegroundMessage;
  }, [onForegroundMessage]);
  /** When this page last sent a push to its own user id, for the delivery time. */
  const selfSendAt = useRef<number | null>(null);

  const isRegistered = client !== null;

  const addLog = useCallback((level: LogLevel, text: string) => {
    seq.current += 1;
    const entry: LogEntry = {
      id: seq.current,
      time: new Date().toLocaleTimeString([], { hour12: false }),
      level,
      text,
    };
    setLogs((prev) => [entry, ...prev].slice(0, 200));
  }, []);

  const setStepError = useCallback((step: StepKey, message: string | null) => {
    setErrors((prev) => {
      const next = { ...prev };
      if (message) {
        next[step] = message;
      } else {
        delete next[step];
      }
      return next;
    });
  }, []);

  const receive = useCallback((via: ReceivedVia, payload: IncomingPayload, data?: unknown) => {
    const now = Date.now();
    let latencyMs: number | undefined;
    if (
      via === 'foreground' &&
      selfSendAt.current &&
      now - selfSendAt.current < LATENCY_WINDOW_MS
    ) {
      latencyMs = now - selfSendAt.current;
      selfSendAt.current = null;
      setLastSend((prev) =>
        prev && prev.target === 'self' && prev.deliveredInMs === undefined
          ? { ...prev, deliveredInMs: latencyMs }
          : prev
      );
    }
    seq.current += 1;
    const message: ReceivedMessage = {
      id: seq.current,
      via,
      title: payload.title || (via === 'silent' ? 'Silent data' : 'Notification'),
      body: payload.body,
      icon: payload.icon,
      data,
      at: now,
      latencyMs,
    };
    setInbox((prev) => [message, ...prev].slice(0, 20));
    return message;
  }, []);

  // First visit: load saved settings, detect what this browser supports, and look for a
  // push subscription left from an earlier visit.
  useEffect(() => {
    const stored = loadConfig();
    const initial: DemoConfig = {
      baseUrl: stored?.baseUrl || DEFAULT_BASE_URL,
      appId: stored?.appId || '',
      publicKey: stored?.publicKey || '',
      secretKey: stored?.secretKey || '',
      userId: stored?.userId || generateUserId(),
      otherUserId: stored?.otherUserId || DEFAULT_OTHER_USER_ID,
    };
    setConfig(initial);
    if (stored) {
      setSavedConfig(initial);
      addLog('ok', 'Settings loaded from localStorage');
    }

    const detected: BrowserSupport = {
      notifications: 'Notification' in window,
      serviceWorker: 'serviceWorker' in navigator,
      pushManager: 'PushManager' in window,
      secureContext: window.isSecureContext,
    };
    setSupport(detected);
    setPermission(detected.notifications ? Notification.permission : 'unsupported');

    findDemoRegistration()
      .then((reg) => reg?.pushManager.getSubscription())
      .then((sub) => {
        if (sub) {
          setEarlierEndpoint(sub.endpoint);
        }
      })
      .catch(() => undefined);
  }, [addLog]);

  // Keep the permission badge live when the user changes it in the site settings.
  useEffect(() => {
    if (!('Notification' in window)) {
      return;
    }
    const sync = () => setPermission(Notification.permission);
    window.addEventListener('focus', sync);
    let status: PermissionStatus | null = null;
    navigator.permissions
      ?.query({ name: 'notifications' })
      .then((s) => {
        status = s;
        s.addEventListener('change', sync);
      })
      .catch(() => undefined);
    return () => {
      window.removeEventListener('focus', sync);
      status?.removeEventListener('change', sync);
    };
  }, []);

  const setField = (field: ConfigField, value: string) =>
    setConfig((prev) => ({ ...prev, [field]: value }));

  const save = () => {
    saveConfig(config);
    setSavedConfig(config);
    addLog('ok', 'Settings saved to localStorage');
    toast.success('Settings saved');
  };

  const newUserId = () => setField('userId', generateUserId());

  const requestPermission = async () => {
    try {
      setRequestingPermission(true);
      setStepError('permission', null);
      addLog('sync', 'Requesting notification permission...');
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        addLog('ok', 'Notification permission granted');
      } else if (result === 'denied') {
        addLog('err', 'Notification permission denied');
        setStepError('permission', 'Notification permission denied');
      } else {
        addLog('warn', 'Notification permission dismissed');
      }
    } catch (error) {
      const msg = errorMessage(error);
      addLog('err', `Permission request failed: ${msg}`);
      setStepError('permission', msg);
    } finally {
      setRequestingPermission(false);
    }
  };

  const registerDevice = async (isRegenerate = false) => {
    const { appId, publicKey, userId, baseUrl } = config;
    if (!appId || !userId) {
      addLog('err', 'Enter the App ID and your user id first');
      setStepError('register', 'Enter the App ID and your user id in step 1.');
      return;
    }
    try {
      setRegistering(true);
      setStepError('register', null);
      addLog(
        'sync',
        isRegenerate ? 'Registering this browser again...' : 'Initializing notification client...'
      );

      const next = initNotificationClient({ baseUrl: toApiUrl(baseUrl), appId, publicKey });

      next.onMessage((payload) => {
        addLog('msg', `onMessage: ${payload.title}`);
        onForegroundRef.current?.(receive('foreground', payload));
      });
      next.onBackgroundMessage((payload) => {
        addLog('msg', `onBackgroundMessage: ${payload.title}`);
        receive('background', payload);
      });
      next.onSilentMessage((data) => {
        addLog('msg', `onSilentMessage: ${JSON.stringify(data)}`);
        receive('silent', {}, data);
      });

      addLog('sync', 'Requesting notification permission...');
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== 'granted') {
        addLog('err', 'Notification permission denied');
        setStepError('permission', 'Notification permission denied');
        setStepError('register', 'Notification permission denied');
        return;
      }
      setStepError('permission', null);

      addLog('sync', 'Registering device...');
      await next.registerDevice({
        externalUserId: userId,
        serviceWorkerPath: SW_PATH,
        serviceWorkerScope: SW_SCOPE,
      });

      const reg = await findDemoRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        const keys = sub.toJSON().keys;
        setDevice({ userId, endpoint: sub.endpoint, p256dh: keys?.p256dh, auth: keys?.auth });
      }

      setClient(next);
      setEarlierEndpoint(null);
      addLog('ok', isRegenerate ? 'Device registered again' : 'Device registered');
      toast.success(isRegenerate ? 'Device registered again' : 'Device registered');
    } catch (error) {
      const msg = errorMessage(error);
      addLog('err', `Registration failed: ${msg}`);
      setStepError('register', msg);
      console.error(error);
    } finally {
      setRegistering(false);
    }
  };

  /** Removes the browser's push subscription only. The gateway keeps the device row. */
  const clearRegistration = async () => {
    try {
      setClearing(true);
      addLog('sync', 'Removing the push subscription from this browser...');
      const reg = await findDemoRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await sub.unsubscribe();
        addLog('ok', 'Push subscription removed');
      }
      setClient(null);
      setDevice(null);
      setEarlierEndpoint(null);
      addLog('ok', 'Registration cleared');
      toast.success('Subscription removed');
    } catch (error) {
      const msg = errorMessage(error);
      addLog('err', `Clear failed: ${msg}`);
      setStepError('register', msg);
      console.error(error);
    } finally {
      setClearing(false);
    }
  };

  /** Tells the gateway to stop sending to this user id on this app. */
  const unregisterDevice = async () => {
    if (!client || !config.userId) {
      addLog('err', 'No active registration to unregister');
      return;
    }
    try {
      setUnregistering(true);
      addLog('sync', 'Unregistering device from the server...');
      await client.unregisterDevice(config.userId);
      setClient(null);
      setDevice(null);
      addLog('ok', 'Device unregistered from the server');
      toast.success('Device unregistered');
    } catch (error) {
      const msg = errorMessage(error);
      addLog('err', `Unregister failed: ${msg}`);
      setStepError('register', msg);
      console.error(error);
    } finally {
      setUnregistering(false);
    }
  };

  const send = async (target: SendTarget, title: string, body: string) => {
    const { appId, secretKey, userId, otherUserId, baseUrl } = config;
    const to = target === 'self' ? userId : otherUserId;
    if (!appId || !secretKey || !to) {
      const msg =
        target === 'self'
          ? 'Enter the App ID and secret key in step 1.'
          : 'Enter the App ID, secret key and the other user id in step 1.';
      addLog('err', msg);
      setStepError('send', msg);
      return;
    }
    const notificationData =
      target === 'self'
        ? {
            title: title || 'Test Notification',
            body: body || 'This is a test notification sent to yourself!',
            icon: '/demo-app/icon.png',
            click_action: '/demo-app/',
          }
        : {
            title: title || 'Notification from Another User',
            body: body || `${userId} sent you a notification!`,
            icon: '/demo-app/icon.png',
            click_action: '/demo-app/',
          };
    try {
      setSending(target);
      setStepError('send', null);
      addLog(
        'sync',
        target === 'self'
          ? 'Sending notification to yourself...'
          : `Sending notification to ${to}...`
      );
      const at = Date.now();
      if (target === 'self') {
        selfSendAt.current = at;
      }
      const serverClient = initServerClient({ baseUrl: toApiUrl(baseUrl), appId, secretKey });
      const result = (await serverClient.notification({
        notificationData,
        externalUsers: [to],
      })) as { notificationId?: string } | undefined;
      setLastSend({
        target,
        to,
        title: notificationData.title,
        notificationId: result?.notificationId,
        at,
      });
      addLog(
        'ok',
        target === 'self'
          ? 'Notification sent (in-app if this tab is focused, OS push if not)'
          : `Notification sent to ${to}`
      );
      toast.success('Notification sent');
    } catch (error) {
      selfSendAt.current = null;
      const msg = errorMessage(error);
      addLog('err', `Send failed: ${msg}`);
      setStepError('send', msg);
    } finally {
      setSending(null);
    }
  };

  const clearLogs = () => setLogs([]);
  const clearInbox = () => setInbox([]);

  const configDirty =
    savedConfig === null
      ? Boolean(config.appId || config.publicKey || config.secretKey)
      : JSON.stringify(savedConfig) !== JSON.stringify(config);

  return {
    config,
    configDirty,
    support,
    permission,
    isRegistered,
    device,
    earlierEndpoint,
    registering,
    unregistering,
    clearing,
    requestingPermission,
    sending,
    lastSend,
    errors,
    logs,
    inbox,
    setField,
    save,
    newUserId,
    requestPermission,
    registerDevice,
    clearRegistration,
    unregisterDevice,
    send,
    clearLogs,
    clearInbox,
  };
}

export type PushDemo = ReturnType<typeof usePushDemo>;
