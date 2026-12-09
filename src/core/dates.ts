/**
 * @module core/dates
 * UTC-safe ISO `YYYY-MM-DD` date validation, arithmetic, clamping and formatting.
 * Never touches local-timezone `Date` getters, avoiding DST and offset bugs.
 */

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;
const ISO_SLICE_END = 10;

const LONG_DATE_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** Returns true when `s` is a real calendar date in `YYYY-MM-DD` format (UTC). */
export function isIsoDate(s: string): boolean {
  if (!ISO_DATE_PATTERN.test(s)) {
    return false;
  }
  const parsed = new Date(`${s}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, ISO_SLICE_END) === s;
}

/** Parses a validated `YYYY-MM-DD` string into UTC midnight epoch milliseconds. */
function toUtcMs(iso: string): number {
  if (!isIsoDate(iso)) {
    throw new RangeError(`Invalid ISO date: ${iso}`);
  }
  return new Date(`${iso}T00:00:00.000Z`).getTime();
}

/** Adds a signed integer number of days to an ISO `YYYY-MM-DD` date in UTC. */
export function addDays(iso: string, days: number): string {
  const targetMs = toUtcMs(iso) + Math.round(days) * MS_PER_DAY;
  return new Date(targetMs).toISOString().slice(0, ISO_SLICE_END);
}

/** Computes the signed whole-day difference `toIso - fromIso` in UTC. */
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((toUtcMs(toIso) - toUtcMs(fromIso)) / MS_PER_DAY);
}

/** Clamps `iso` into the inclusive `[minIso, maxIso]` date interval. */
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

/** Formats an ISO `YYYY-MM-DD` date as e.g. `"Sat, 21 Feb 2026"` (`en-IN`, UTC). */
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
