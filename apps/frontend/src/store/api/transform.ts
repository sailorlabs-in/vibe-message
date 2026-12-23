import type { ApiEnvelope, ApiMessageEnvelope, MessageResult } from './types';

/** `{ success, data }` → `data`. */
export function unwrapData<T>(response: ApiEnvelope<T>): T {
  return response.data;
}

/** `{ success, data: T[] }` → `T[]`, tolerating a bare array or a missing `data`. */
export function unwrapList<T>(response: ApiEnvelope<T[]> | T[] | null | undefined): T[] {
  if (Array.isArray(response)) {
    return response;
  }
  return Array.isArray(response?.data) ? response.data : [];
}

/** `{ success, message }` → `{ message }`. */
export function unwrapMessage(response: ApiMessageEnvelope | undefined): MessageResult {
  return { message: response?.message ?? '' };
}
