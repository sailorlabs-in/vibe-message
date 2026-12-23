import { useEffect, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { useGetNotificationPayloadQuery } from '@/store/api';
import { decryptNotificationPayload, isPayloadEncrypted } from '@/utils/crypto';
import type { PushPayload } from './PushUtils';

export interface HistoryPayloadData {
  id: number;
  /** What is stored in notifications.payload_json (ciphertext, or legacy plain JSON). */
  encrypted_payload: string;
  payload: PushPayload;
  is_encrypted: boolean;
}

/**
 * The decrypted payload of one notification, from the gateway
 * (GET /apps/:id/notifications/:nid/preview-payload, cached 10 min by RTK Query). If that
 * request fails, the stored payload_json is decrypted on the client instead, as the
 * dashboard always has. `failed` is true only when neither works.
 */
export function useHistoryPayload(
  appId: string,
  notificationId: number | null,
  rawPayloadJson: string | undefined,
  enabled: boolean
) {
  const skip = !enabled || !notificationId;
  const query = useGetNotificationPayloadQuery(
    { appId, notificationId: notificationId ?? 0 },
    { skip }
  );

  const fallback = useMemo<HistoryPayloadData | null>(() => {
    if (skip || !query.isError || !rawPayloadJson || !notificationId) {
      return null;
    }
    return {
      id: notificationId,
      encrypted_payload: rawPayloadJson,
      payload: decryptNotificationPayload<PushPayload>(rawPayloadJson),
      is_encrypted: isPayloadEncrypted(rawPayloadJson),
    };
  }, [skip, query.isError, rawPayloadJson, notificationId]);

  // `currentData`: never the previous notification's payload while this one loads.
  const data: HistoryPayloadData | null = skip
    ? null
    : query.currentData
      ? (query.currentData as HistoryPayloadData)
      : fallback;
  const failed = !skip && query.isError && !fallback;

  // One toast per failed notification, not per render.
  const toasted = useRef<number | null>(null);
  useEffect(() => {
    if (failed && notificationId && toasted.current !== notificationId) {
      toasted.current = notificationId;
      toast.error('Failed to preview payload');
    }
    if (!failed) {
      toasted.current = null;
    }
  }, [failed, notificationId]);

  return {
    data,
    loading: !skip && !data && !failed,
    failed,
    /** Re-requests the gateway preview (e.g. a Retry button). */
    retry: query.refetch,
  };
}

/** The click target a payload opens: click_action, or data.url for older payloads. */
export function payloadClickUrl(payload?: PushPayload | null): string | null {
  if (!payload) {
    return null;
  }
  if (payload.click_action) {
    return payload.click_action;
  }
  const data = payload.data as { url?: unknown } | undefined;
  return data && typeof data === 'object' && typeof data.url === 'string' ? data.url : null;
}
