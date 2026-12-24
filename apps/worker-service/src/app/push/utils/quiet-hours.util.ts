/**
 * Pure time-of-day helpers for per-device delivery rules (quiet hours, daily
 * frequency caps). Every calculation uses the device's own IANA timezone through
 * `Intl.DateTimeFormat`; an unknown or empty timezone falls back to UTC.
 */

const MINUTES_PER_DAY = 24 * 60;
const MS_PER_MINUTE = 60 * 1000;
const TIME_OF_DAY = /^([01]\d|2[0-3]):([0-5]\d)$/;

export interface LocalTime {
  /** `YYYY-MM-DD` in the timezone. */
  date: string;
  /** Minutes since local midnight (0-1439). */
  minutes: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

const getFormatter = (timeZone: string): Intl.DateTimeFormat => {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
};

/** Returns `timeZone` when `Intl` knows it, otherwise `'UTC'`. */
export const resolveTimeZone = (timeZone: string | null | undefined): string => {
  if (!timeZone) {
    return 'UTC';
  }
  try {
    getFormatter(timeZone);
    return timeZone;
  } catch {
    return 'UTC';
  }
};

/** Local calendar date and minute of day of `now` in `timeZone`. */
export const getLocalTime = (now: Date, timeZone: string | null | undefined): LocalTime => {
  const parts = getFormatter(resolveTimeZone(timeZone)).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? '00';
  // Some ICU versions still print midnight as "24" despite h23.
  const hour = parseInt(get('hour'), 10) % 24;
  const minute = parseInt(get('minute'), 10);
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: hour * 60 + minute,
  };
};

/** `YYYY-MM-DD` of `now` in `timeZone` (the frequency-cap bucket). */
export const getLocalDate = (now: Date, timeZone: string | null | undefined): string =>
  getLocalTime(now, timeZone).date;

/** Parses `'HH:MM'` (24 h) into minutes since midnight; null when malformed. */
export const parseTimeOfDay = (value: string | null | undefined): number | null => {
  const match = value ? TIME_OF_DAY.exec(value.trim()) : null;
  return match ? parseInt(match[1], 10) * 60 + parseInt(match[2], 10) : null;
};

/**
 * True when `minutes` is inside the window [start, end). A window whose start is
 * after its end wraps around midnight (22:00-07:00). start === end is "off".
 */
export const isWithinQuietWindow = (minutes: number, start: number, end: number): boolean => {
  if (start === end) {
    return false;
  }
  return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
};

/**
 * When `now` falls inside the quiet hours of a device in `timeZone`, returns the
 * instant (ms since epoch, on a whole minute) the quiet hours end; otherwise null.
 * The result is stable for the whole window, so a retried job computes the same
 * value. Either bound missing or malformed means quiet hours are off.
 */
export const getQuietHoursEnd = (
  now: Date,
  timeZone: string | null | undefined,
  quietStart: string | null | undefined,
  quietEnd: string | null | undefined
): number | null => {
  const start = parseTimeOfDay(quietStart);
  const end = parseTimeOfDay(quietEnd);
  if (start === null || end === null) {
    return null;
  }
  const { minutes } = getLocalTime(now, timeZone);
  if (!isWithinQuietWindow(minutes, start, end)) {
    return null;
  }
  const minutesUntilEnd = (end - minutes + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const minuteStart = Math.floor(now.getTime() / MS_PER_MINUTE) * MS_PER_MINUTE;
  return minuteStart + minutesUntilEnd * MS_PER_MINUTE;
};
