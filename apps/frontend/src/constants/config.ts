/** Base URL of the gateway API. `VITE_API_URL=/api` (or unset) means same origin. */
export const API_BASE_URL =
  import.meta.env.VITE_API_URL && import.meta.env.VITE_API_URL !== '/api'
    ? import.meta.env.VITE_API_URL
    : `${window.location.origin}/api`;

/** Hosted pages that self-hosted instances redirect to instead of rendering locally. */
export const ORIGINAL_DOCS_URL = 'https://vibemessage.sailorlabs.in/docs';
export const ORIGINAL_TERMS_URL = 'https://vibemessage.sailorlabs.in/terms-of-service';
export const ORIGINAL_LICENSE_URL = 'https://vibemessage.sailorlabs.in/license';
