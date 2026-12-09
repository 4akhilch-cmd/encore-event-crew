/**
 * @module core/dates
 * UTC-safe ISO `YYYY-MM-DD` date validation, arithmetic, clamping and formatting.
 * Never touches local-timezone `Date` getters, avoiding DST and offset bugs.
 */
import { CORE_FORMAT, CORE_TIME } from '../config';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const LONG_DATE_FORMATTER = new Intl.DateTimeFormat(CORE_FORMAT.locale, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/**
 * Checks whether a string is a real calendar date in `YYYY-MM-DD` ISO format (UTC).
 *
 * @param s - Candidate date string.
 * @returns `true` if `s` matches `YYYY-MM-DD` and resolves to the same UTC calendar date.
 */
export function isIsoDate(s: string): boolean {
  if (!ISO_DATE_PATTERN.test(s)) {
    return false;
  }
  const parsed = new Date(`${s}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, CORE_TIME.isoDateLength) === s
  );
}

/**
 * Parses a validated `YYYY-MM-DD` string into UTC midnight epoch milliseconds.
 *
 * @param iso - ISO date string.
 * @returns Milliseconds since the Unix epoch at `00:00:00.000Z`.
 */
function toUtcMs(iso: string): number {
  if (!isIsoDate(iso)) {
    throw new RangeError(`Invalid ISO date: ${iso}`);
  }
  return new Date(`${iso}T00:00:00.000Z`).getTime();
}

/**
 * Adds a signed integer number of calendar days to an ISO `YYYY-MM-DD` date in UTC.
 *
 * @param iso - Base calendar date (`YYYY-MM-DD`).
 * @param days - Signed day offset to add.
 * @returns Resulting UTC calendar date as `YYYY-MM-DD`.
 */
export function addDays(iso: string, days: number): string {
  const targetMs = toUtcMs(iso) + Math.round(days) * CORE_TIME.msPerDay;
  return new Date(targetMs).toISOString().slice(0, CORE_TIME.isoDateLength);
}

/**
 * Computes the signed whole-day difference `toIso - fromIso` in UTC.
 *
 * @param fromIso - Start calendar date (`YYYY-MM-DD`).
 * @param toIso - End calendar date (`YYYY-MM-DD`).
 * @returns Signed integer number of days from `fromIso` to `toIso`.
 */
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((toUtcMs(toIso) - toUtcMs(fromIso)) / CORE_TIME.msPerDay);
}

/**
 * Clamps `iso` into the inclusive `[minIso, maxIso]` date interval.
 *
 * @param iso - Candidate ISO date (`YYYY-MM-DD`).
 * @param minIso - Inclusive lower bound (`YYYY-MM-DD`).
 * @param maxIso - Inclusive upper bound (`YYYY-MM-DD`).
 * @returns Clamped ISO date within `[minIso, maxIso]`.
 */
export function clampDate(iso: string, minIso: string, maxIso: string): string {
  toUtcMs(iso);
  toUtcMs(minIso);
  toUtcMs(maxIso);
  if (iso < minIso) {
    return minIso;
  }
  if (iso > maxIso) {
    return maxIso;
  }
  return iso;
}

/**
 * Formats an ISO `YYYY-MM-DD` date as e.g. `"Sat, 21 Feb 2026"` (`en-IN`, UTC).
 *
 * @param iso - Validated ISO date (`YYYY-MM-DD`).
 * @returns Human-readable weekday, day, short month and year in UTC.
 */
export function formatDateLong(iso: string): string {
  let weekday = '';
  let day = '';
  let month = '';
  let year = '';
  for (const part of LONG_DATE_FORMATTER.formatToParts(new Date(toUtcMs(iso)))) {
    if (part.type === 'weekday') weekday = part.value;
    else if (part.type === 'day') day = part.value;
    else if (part.type === 'month') month = part.value;
    else if (part.type === 'year') year = part.value;
  }
  return `${weekday}, ${day} ${month} ${year}`;
}
