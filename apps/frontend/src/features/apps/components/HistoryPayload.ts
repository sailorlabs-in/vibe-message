import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import ApiRequest from '@/utils/ApiRequest';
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
 * Loads the decrypted payload of one notification from the gateway
 * (GET /apps/:id/notifications/:nid/preview-payload). If that request fails, it decrypts the
 * stored payload_json on the client instead, as the dashboard always has.
 */
export function useHistoryPayload(
  appId: string,
  notificationId: number | null,
  rawPayloadJson: string | undefined,
  enabled: boolean
) {
  const [data, setData] = useState<HistoryPayloadData | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled || !notificationId) {
      setData(null);
      setFailed(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    setData(null);
    (async () => {
      try {
        const res = await ApiRequest(
          `/apps/${appId}/notifications/${notificationId}/preview-payload`,
          'get'
        );
        if (!cancelled) {
          if (res?.data) {
            setData(res.data as HistoryPayloadData);
          } else {
            setFailed(true);
          }
        }
      } catch {
        if (cancelled) {
          return;
        }
        if (rawPayloadJson) {
          setData({
            id: notificationId,
            encrypted_payload: rawPayloadJson,
            payload: decryptNotificationPayload<PushPayload>(rawPayloadJson),
            is_encrypted: isPayloadEncrypted(rawPayloadJson),
          });
        } else {
          setFailed(true);
          toast.error('Failed to preview payload');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [appId, notificationId, rawPayloadJson, enabled]);

  return { data, loading: loading || (enabled && !!notificationId && !data && !failed), failed };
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
