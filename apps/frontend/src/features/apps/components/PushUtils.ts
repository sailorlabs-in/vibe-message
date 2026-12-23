import { decryptPayload, isPayloadEncrypted } from '@/utils/crypto';

/** Shape of a notification payload as the dashboard sends and stores it. */
export interface PushPayload {
  title?: string;
  body?: string;
  icon?: string;
  image?: string;
  click_action?: string;
  data?: unknown;
  silent?: boolean;
}

interface ApiErrorShape {
  response?: { data?: { message?: unknown; errorCode?: unknown } };
}

/** The API's own message when it sent one, else the fallback. */
export function pushErrorMessage(error: unknown, fallback: string): string {
  const message = (error as ApiErrorShape | null)?.response?.data?.message;
  return typeof message === 'string' && message ? message : fallback;
}

/** True when the request was cancelled by ApiRequest (a newer identical GET replaced it). */
export function isCancelled(error: unknown): boolean {
  return error instanceof Error && error.message === 'Request Cancelled';
}

export function formatPushDateTime(value?: string | Date | null): string {
  if (!value) {
    return 'Unknown';
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    return 'Unknown';
  }
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "in 3 h", "in 2 d", "5 min ago": a short relative hint next to an absolute time. */
export function relativeTime(value?: string | Date | null, now = Date.now()): string {
  if (!value) {
    return '';
  }
  const t = (value instanceof Date ? value : new Date(value)).getTime();
  if (Number.isNaN(t)) {
    return '';
  }
  const diff = t - now;
  const abs = Math.abs(diff);
  const min = Math.round(abs / 60000);
  let text: string;
  if (min < 1) {
    return diff >= 0 ? 'in under a minute' : 'just now';
  } else if (min < 60) {
    text = `${min} min`;
  } else if (min < 60 * 24) {
    text = `${Math.round(min / 60)} h`;
  } else {
    text = `${Math.round(min / (60 * 24))} d`;
  }
  return diff >= 0 ? `in ${text}` : `${text} ago`;
}

/**
 * Reads a stored payload_json for list display. Ciphertext is decrypted with the dashboard's
 * copy of the system key; when that key does not match (or the row is corrupt) it returns null
 * instead of guessing, and the full payload is still available from the preview endpoint.
 */
export function readStoredPayload(raw?: string | null): PushPayload | null {
  if (!raw) {
    return null;
  }
  try {
    const value: unknown = isPayloadEncrypted(raw) ? decryptPayload(raw) : JSON.parse(raw);
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    return parsed && typeof parsed === 'object' ? (parsed as PushPayload) : null;
  } catch {
    return null;
  }
}

/** Splits "a, b\nc" into unique, trimmed external user ids. */
export function parseUserIds(input: string): string[] {
  return Array.from(
    new Set(
      input
        .split(/[,\n]/)
        .map((id) => id.trim())
        .filter((id) => id.length > 0)
    )
  );
}

/** Parses a stored target_user_ids column (JSON array) into a list, or null for "all devices". */
export function readTargets(raw?: string | null): string[] | null {
  if (!raw) {
    return null;
  }
  try {
    const ids: unknown = JSON.parse(raw);
    if (Array.isArray(ids)) {
      return ids.length === 0 ? null : ids.map(String);
    }
  } catch {
    // Not JSON: show it as a single id below.
  }
  return [raw];
}

export function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}
