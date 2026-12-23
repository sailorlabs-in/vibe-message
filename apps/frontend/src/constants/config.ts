const DEFAULT_DEV_BACKEND_URL = 'http://localhost:3201';

/**
 * Base URL of the gateway API:
 * - `VITE_API_URL` when it is an absolute URL;
 * - in dev mode, `VITE_BACKEND_URL` + `/api` (the browser calls the gateway directly);
 * - otherwise `/api` on the console's own origin.
 */
function resolveApiBaseUrl(): string {
  const apiUrl = import.meta.env.VITE_API_URL;
  if (apiUrl && /^https?:\/\//i.test(apiUrl)) {
    return apiUrl.replace(/\/+$/, '');
  }

  if (import.meta.env.DEV) {
    const backendUrl = (import.meta.env.VITE_BACKEND_URL || DEFAULT_DEV_BACKEND_URL).replace(
      /\/+$/,
      ''
    );
    return `${backendUrl}/api`;
  }

  return `${window.location.origin}/api`;
}

export const API_BASE_URL = resolveApiBaseUrl();

/** Hosted pages that self-hosted instances redirect to instead of rendering locally. */
export const ORIGINAL_DOCS_URL = 'https://vibemessage.sailorlabs.in/docs';
export const ORIGINAL_TERMS_URL = 'https://vibemessage.sailorlabs.in/terms-of-service';
export const ORIGINAL_LICENSE_URL = 'https://vibemessage.sailorlabs.in/license';
