const FALLBACK_ZONES = [
  'UTC',
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Africa/Johannesburg',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

/** The browser's IANA time zone, or UTC when it cannot be read. */
export function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/**
 * Time zones for the cron editor: UTC first, then the browser's zone, then every other
 * IANA zone the browser knows. `current` is kept even if the browser does not list it.
 */
export function timezoneOptions(current?: string): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  let all: string[] = FALLBACK_ZONES;
  try {
    if (typeof intl.supportedValuesOf === 'function') {
      all = intl.supportedValuesOf('timeZone');
    }
  } catch {
    all = FALLBACK_ZONES;
  }
  const head = ['UTC', browserTimezone(), current].filter((z): z is string => Boolean(z));
  return Array.from(new Set([...head, ...all]));
}
