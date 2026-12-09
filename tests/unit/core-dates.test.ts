import { describe, expect, it } from 'vitest';
import { addDays, clampDate, daysBetween, formatDateLong, isIsoDate } from '../../src/core/dates';

describe('core/dates', () => {
  describe('isIsoDate', () => {
    it('accepts valid ISO calendar dates including leap years', () => {
      expect(isIsoDate('2026-02-21')).toBe(true);
      expect(isIsoDate('2024-02-29')).toBe(true);
      expect(isIsoDate('2026-12-31')).toBe(true);
      expect(isIsoDate('2029-01-01')).toBe(true);
    });

    it('rejects malformed strings and impossible calendar dates', () => {
      expect(isIsoDate('')).toBe(false);
      expect(isIsoDate('21-02-2026')).toBe(false);
      expect(isIsoDate('2026/02/21')).toBe(false);
      expect(isIsoDate('2026-2-21')).toBe(false);
      expect(isIsoDate('2026-02-29')).toBe(false);
      expect(isIsoDate('2026-04-31')).toBe(false);
      expect(isIsoDate('2026-13-01')).toBe(false);
      expect(isIsoDate('2026-00-10')).toBe(false);
      expect(isIsoDate('2026-01-00')).toBe(false);
    });
  });

  describe('addDays', () => {
    it('adds positive, zero and negative days across month and year boundaries in UTC', () => {
      expect(addDays('2026-02-21', 0)).toBe('2026-02-21');
      expect(addDays('2026-02-21', 10)).toBe('2026-03-03');
      expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
      expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
      expect(addDays('2026-12-09', 1095)).toBe('2029-12-08');
    });

    it('throws RangeError when passed an invalid ISO date', () => {
      expect(() => addDays('2026-02-30', 5)).toThrow(RangeError);
    });
  });

  describe('daysBetween', () => {
    it('returns signed whole-day differences across years', () => {
      expect(daysBetween('2026-12-09', '2026-12-09')).toBe(0);
      expect(daysBetween('2026-12-09', '2026-12-10')).toBe(1);
      expect(daysBetween('2026-12-10', '2026-12-09')).toBe(-1);
      expect(daysBetween('2026-12-09', '2027-02-22')).toBe(75);
      expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2);
    });

    it('throws RangeError on invalid endpoints', () => {
      expect(() => daysBetween('bad', '2026-12-09')).toThrow(RangeError);
      expect(() => daysBetween('2026-12-09', '2026-99-99')).toThrow(RangeError);
    });
  });

  describe('clampDate', () => {
    it('clamps below min, above max and preserves in-range dates', () => {
      expect(clampDate('2026-01-01', '2026-02-01', '2026-03-01')).toBe('2026-02-01');
      expect(clampDate('2026-04-15', '2026-02-01', '2026-03-01')).toBe('2026-03-01');
      expect(clampDate('2026-02-15', '2026-02-01', '2026-03-01')).toBe('2026-02-15');
      expect(clampDate('2026-02-01', '2026-02-01', '2026-02-01')).toBe('2026-02-01');
    });

    it('throws RangeError when any date argument is invalid', () => {
      expect(() => clampDate('nope', '2026-02-01', '2026-03-01')).toThrow(RangeError);
    });
  });

  describe('formatDateLong', () => {
    it('formats ISO dates consistently in en-IN UTC format', () => {
      expect(formatDateLong('2026-02-21')).toBe('Sat, 21 Feb 2026');
      expect(formatDateLong('2026-12-09')).toBe('Wed, 9 Dec 2026');
    });

    it('throws RangeError on invalid ISO strings', () => {
      expect(() => formatDateLong('invalid')).toThrow(RangeError);
    });
  });
});
