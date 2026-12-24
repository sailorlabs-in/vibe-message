import {
  getLocalDate,
  getLocalTime,
  getQuietHoursEnd,
  isWithinQuietWindow,
  parseTimeOfDay,
  resolveTimeZone,
} from './quiet-hours.util';

const at = (iso: string) => new Date(iso);
const min = (hh: number, mm = 0) => hh * 60 + mm;

describe('quiet-hours util', () => {
  describe('parseTimeOfDay', () => {
    it('parses HH:MM into minutes', () => {
      expect(parseTimeOfDay('00:00')).toBe(0);
      expect(parseTimeOfDay('07:30')).toBe(450);
      expect(parseTimeOfDay('23:59')).toBe(1439);
    });

    it.each([null, undefined, '', '24:00', '7:30', '12:60', 'noon'])('rejects %p', (value) => {
      expect(parseTimeOfDay(value as string | null | undefined)).toBeNull();
    });
  });

  describe('resolveTimeZone', () => {
    it('keeps a known zone and falls back to UTC otherwise', () => {
      expect(resolveTimeZone('Asia/Kolkata')).toBe('Asia/Kolkata');
      expect(resolveTimeZone('Asia/Calcutta')).toBe('Asia/Calcutta');
      expect(resolveTimeZone('Not/AZone')).toBe('UTC');
      expect(resolveTimeZone(null)).toBe('UTC');
      expect(resolveTimeZone('')).toBe('UTC');
    });
  });

  describe('getLocalTime / getLocalDate', () => {
    it('converts to the device timezone', () => {
      expect(getLocalTime(at('2026-12-24T20:15:00Z'), 'Asia/Kolkata')).toEqual({
        date: '2026-12-25',
        minutes: min(1, 45),
      });
      expect(getLocalTime(at('2026-12-24T03:00:00Z'), 'America/New_York')).toEqual({
        date: '2026-12-23',
        minutes: min(22),
      });
    });

    it('reports midnight as minute 0', () => {
      expect(getLocalTime(at('2026-12-24T00:00:00Z'), 'UTC').minutes).toBe(0);
    });

    it('uses UTC for an unknown timezone', () => {
      expect(getLocalDate(at('2026-12-24T23:30:00Z'), 'Bogus/Zone')).toBe('2026-12-24');
    });
  });

  describe('isWithinQuietWindow', () => {
    it('handles a same-day window [start, end)', () => {
      expect(isWithinQuietWindow(min(13), min(12), min(14))).toBe(true);
      expect(isWithinQuietWindow(min(12), min(12), min(14))).toBe(true);
      expect(isWithinQuietWindow(min(14), min(12), min(14))).toBe(false);
      expect(isWithinQuietWindow(min(11, 59), min(12), min(14))).toBe(false);
    });

    it('handles a window that wraps around midnight', () => {
      expect(isWithinQuietWindow(min(23), min(22), min(7))).toBe(true);
      expect(isWithinQuietWindow(min(0), min(22), min(7))).toBe(true);
      expect(isWithinQuietWindow(min(6, 59), min(22), min(7))).toBe(true);
      expect(isWithinQuietWindow(min(7), min(22), min(7))).toBe(false);
      expect(isWithinQuietWindow(min(12), min(22), min(7))).toBe(false);
    });

    it('treats start === end as off', () => {
      expect(isWithinQuietWindow(min(9), min(9), min(9))).toBe(false);
    });
  });

  describe('getQuietHoursEnd', () => {
    it('returns null outside quiet hours or when either bound is missing', () => {
      expect(getQuietHoursEnd(at('2026-12-24T12:00:00Z'), 'UTC', '22:00', '07:00')).toBeNull();
      expect(getQuietHoursEnd(at('2026-12-24T23:00:00Z'), 'UTC', '22:00', null)).toBeNull();
      expect(getQuietHoursEnd(at('2026-12-24T23:00:00Z'), 'UTC', null, '07:00')).toBeNull();
    });

    it('returns the next end across midnight', () => {
      expect(getQuietHoursEnd(at('2026-12-24T23:10:30Z'), 'UTC', '22:00', '07:00')).toBe(
        at('2026-12-25T07:00:00Z').getTime()
      );
      expect(getQuietHoursEnd(at('2026-12-25T03:00:00Z'), 'UTC', '22:00', '07:00')).toBe(
        at('2026-12-25T07:00:00Z').getTime()
      );
    });

    it('computes the end in the device timezone', () => {
      // 23:30 IST on 24 Dec = 18:00 UTC; quiet hours end 07:00 IST = 01:30 UTC on 25 Dec.
      expect(getQuietHoursEnd(at('2026-12-24T18:00:00Z'), 'Asia/Kolkata', '22:00', '07:00')).toBe(
        at('2026-12-25T01:30:00Z').getTime()
      );
      // The same instant is 13:00 in New York: not quiet.
      expect(
        getQuietHoursEnd(at('2026-12-24T18:00:00Z'), 'America/New_York', '22:00', '07:00')
      ).toBeNull();
    });

    it('is stable across the whole window (retries compute the same instant)', () => {
      const a = getQuietHoursEnd(at('2026-12-24T22:01:00Z'), 'UTC', '22:00', '07:00');
      const b = getQuietHoursEnd(at('2026-12-25T06:59:59Z'), 'UTC', '22:00', '07:00');
      expect(a).toBe(b);
    });
  });
});
