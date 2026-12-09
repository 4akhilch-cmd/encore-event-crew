/**
 * @module ui/format
 * Pure formatting, date math, and stable input-hashing helpers for the UI.
 */
import type { EventInput, EventType } from '../core/types';

const MS_PER_DAY = 86_400_000;
const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

const EVENT_TYPE_LABELS: Readonly<Record<EventType, string>> = {
  wedding: 'Wedding',
  birthday: 'Birthday',
  conference: 'Conference',
  corporate: 'Corporate event',
  party: 'Party',
  meetup: 'Meetup',
  other: 'Other event',
};

const IN_CURRENCY_FORMATTER = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

const LONG_DATE_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** Formats a whole rupee amount using Indian numbering (e.g. `₹6,00,000`). */
export function formatRupees(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}₹${IN_CURRENCY_FORMATTER.format(Math.abs(rounded))}`;
}

/** Returns the human-readable label for an event type. */
export function formatEventType(type: EventType): string {
  return EVENT_TYPE_LABELS[type];
}

/** Formats an ISO `YYYY-MM-DD` date into a readable label like `22 Feb 2027`. */
export function formatIsoDate(iso: string): string {
  const parsed = parseIsoDateUtc(iso);
  if (!parsed) return iso;
  return LONG_DATE_FORMATTER.format(parsed);
}

/** Parses an ISO `YYYY-MM-DD` string into a UTC Date, or null if invalid. */
export function parseIsoDateUtc(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

/** Returns a local calendar date as ISO `YYYY-MM-DD`. */
export function toLocalIsoDate(date: Date): string {
  const y = String(date.getFullYear());
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Returns today's local date as ISO `YYYY-MM-DD`. */
export function todayIso(): string {
  return toLocalIsoDate(new Date());
}

/** Adds whole days to an ISO `YYYY-MM-DD` date string. */
export function addDaysIso(iso: string, days: number): string {
  const parsed = parseIsoDateUtc(iso);
  if (!parsed) return iso;
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

/** Adds whole years to an ISO `YYYY-MM-DD` date string. */
export function addYearsIso(iso: string, years: number): string {
  const parsed = parseIsoDateUtc(iso);
  if (!parsed) return iso;
  parsed.setUTCFullYear(parsed.getUTCFullYear() + years);
  return parsed.toISOString().slice(0, 10);
}

/** Returns whole days between `startIso` and `endIso` (end minus start). */
export function daysBetweenIso(startIso: string, endIso: string): number {
  const start = parseIsoDateUtc(startIso);
  const end = parseIsoDateUtc(endIso);
  if (!start || !end) return 0;
  return Math.round((end.getTime() - start.getTime()) / MS_PER_DAY);
}

/** Computes a compact deterministic FNV-1a hash key for localStorage persistence. */
export function hashEventInput(input: EventInput): string {
  const raw = [
    input.eventType,
    input.eventDate,
    String(input.budget),
    String(input.guests),
    input.notes ?? '',
  ].join('|');
  let hash = FNV_OFFSET_BASIS;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash.toString(36);
}
