import { useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import type {
  InboxItem,
  InboxWidgetOptions,
  PreferenceCenterOptions,
  SoftAskOptions,
  SoftAskResult,
} from '../index';
import { useVibe } from './context';

/** Props shared by the widget wrappers: the host `<div>`'s class and style. */
export interface WidgetHostProps {
  className?: string;
  style?: CSSProperties;
  id?: string;
}

/** Stable identity of widget options; functions are left out (they are read through refs). */
function serialize(options: object): string {
  return JSON.stringify(options, (_key, value) =>
    typeof value === 'function' ? undefined : value
  );
}

// ─── <VibeInbox /> ───────────────────────────────────────────────────────────

/** Props of {@link VibeInbox}: the inbox widget options plus host `<div>` props. */
export type VibeInboxProps = InboxWidgetOptions & WidgetHostProps;

/**
 * Notification inbox (bell button, unread badge, dropdown list) for the signed-in user.
 * `userHash` comes from your server: `server.createUserHash(userId)`.
 *
 * Renders an empty `<div>` on the server; the widget is mounted after hydration and re-mounted
 * when an option other than a callback changes.
 */
export function VibeInbox(props: VibeInboxProps) {
  const { className, style, id, onItemClick, ...options } = props;
  const { client } = useVibe();
  const hostRef = useRef<HTMLDivElement>(null);
  const onItemClickRef = useRef(onItemClick);
  onItemClickRef.current = onItemClick;
  const key = serialize(options);
  const latestOptions = useRef(options);
  latestOptions.current = options;

  useEffect(() => {
    const host = hostRef.current;
    if (!client || !host) {
      return undefined;
    }
    const unmount = client.mountInbox(host, {
      ...latestOptions.current,
      // Keep the widget's default (open click_action) when no handler is given.
      onItemClick: onItemClickRef.current
        ? (item: InboxItem) => onItemClickRef.current?.(item)
        : undefined,
    });
    return () => unmount();
    // `key` captures every serializable option; callbacks are read through refs.
  }, [client, key, Boolean(onItemClick)]);

  return <div ref={hostRef} className={className} style={style} id={id} />;
}

// ─── <VibePreferenceCenter /> ────────────────────────────────────────────────

/** Props of {@link VibePreferenceCenter}: the preference center options plus host `<div>` props. */
export type VibePreferenceCenterProps = PreferenceCenterOptions & WidgetHostProps;

/**
 * Topic checkboxes (and optional "pause" buttons) for the registered user's device.
 * Needs a registered user (`usePushSubscription().subscribe`). Renders an empty `<div>` on the
 * server; re-mounted when `categories` or another non-callback option changes.
 */
export function VibePreferenceCenter(props: VibePreferenceCenterProps) {
  const { className, style, id, onChange, ...options } = props;
  const { client, notifyChange } = useVibe();
  const hostRef = useRef<HTMLDivElement>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const key = serialize(options);
  const latestOptions = useRef(options);
  latestOptions.current = options;

  useEffect(() => {
    const host = hostRef.current;
    if (!client || !host) {
      return undefined;
    }
    const unmount = client.mountPreferenceCenter(host, {
      ...latestOptions.current,
      onChange: (topics: string[]) => {
        onChangeRef.current?.(topics);
        // Let useTopics() consumers re-read.
        notifyChange();
      },
    });
    return () => unmount();
    // `key` captures every serializable option; callbacks are read through refs.
  }, [client, key, notifyChange]);

  return <div ref={hostRef} className={className} style={style} id={id} />;
}

// ─── <VibeSoftAsk /> ─────────────────────────────────────────────────────────

/** Props of {@link VibeSoftAsk}. */
export interface VibeSoftAskProps extends SoftAskOptions {
  /** Called once with what the user chose (`'granted' | 'denied' | 'later' | 'dismissed' | 'unsupported'`). */
  onResult?: (result: SoftAskResult) => void;
  /** Show only while this is true (e.g. after sign-in, or after the second visit). Default true. */
  when?: boolean;
}

/**
 * Pre-permission banner shown once on mount (`client.showSoftAsk`). The banner itself respects
 * the browser permission and its "ask again after N days" window. Renders nothing itself.
 *
 * @example
 * ```tsx
 * <VibeSoftAsk when={!!user} externalUserId={user?.id} onResult={(r) => track('soft_ask', r)} />
 * ```
 */
export function VibeSoftAsk(props: VibeSoftAskProps) {
  const { onResult, when = true, ...options } = props;
  const { client, notifyChange } = useVibe();
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;
  const latestOptions = useRef(options);
  latestOptions.current = options;
  // One banner per client, also under StrictMode's double effect run.
  const shownFor = useRef<object | null>(null);

  useEffect(() => {
    if (!client || !when || shownFor.current === client) {
      return;
    }
    shownFor.current = client;
    client
      .showSoftAsk(latestOptions.current)
      .then((result) => {
        notifyChange();
        onResultRef.current?.(result);
      })
      .catch((err) => {
        console.warn('[vibe-message] Soft ask failed:', err);
      });
  }, [client, when, notifyChange]);

  return null;
}
