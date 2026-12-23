import type { DemoConfig } from './types';

/** Same key as the earlier demo, so saved settings carry over. */
const STORAGE_KEY = 'fcm-demo-config';

export const DEFAULT_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
export const DEFAULT_OTHER_USER_ID = 'user-2';

export const generateUserId = () => `user-${Math.random().toString(36).substring(2, 9)}`;

/** The SDK expects the gateway's /api root. Adds it when the user left it out. */
export const toApiUrl = (baseUrl: string) => {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
};

export function loadConfig(): Partial<DemoConfig> | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? (JSON.parse(stored) as Partial<DemoConfig>) : null;
  } catch {
    return null;
  }
}

export function saveConfig(config: DemoConfig) {
  if (typeof window === 'undefined') {
    return;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}
