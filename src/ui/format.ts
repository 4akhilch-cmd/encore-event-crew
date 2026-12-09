/**
 * @module ui/format
 * Pure formatting, local-date, and stable input-hashing helpers for the UI.
 * All UTC ISO date validation and arithmetic delegates to `src/core/dates.ts`.
 */
import { addDays, daysBetween, formatDateLong, isIsoDate } from '../core/dates';
import type { EventInput, EventType } from '../core/types';

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const ISO_DATE_LENGTH = 10;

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

/**
 * Formats a whole rupee amount using Indian numbering (e.g. `₹6,00,000`).
 * @param amount Whole rupee figure.
 * @returns Formatted INR currency string.
 */
export function formatRupees(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}₹${IN_CURRENCY_FORMATTER.format(Math.abs(rounded))}`;
}

/**
 * Returns the human-readable label for an event type.
 * @param type Event type identifier.
 * @returns Display label.
 */
export function formatEventType(type: EventType): string {
  return EVENT_TYPE_LABELS[type];
}

/**
 * Formats an ISO `YYYY-MM-DD` date via `core/dates.formatDateLong`, falling back
 * to the raw string if invalid.
 * @param iso Candidate ISO date string.
 * @returns Readable date string.
 */
export function formatIsoDate(iso: string): string {
  return isIsoDate(iso) ? formatDateLong(iso) : iso;
}

/**
 * Returns a local calendar date as ISO `YYYY-MM-DD`.
 * @param date JavaScript Date instance.
 * @returns Local `YYYY-MM-DD` string.
 */
export function toLocalIsoDate(date: Date): string {
  const y = String(date.getFullYear());
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns today's local date as ISO `YYYY-MM-DD`.
 * @returns Local `YYYY-MM-DD` string for today.
 */
export function todayIso(): string {
  return toLocalIsoDate(new Date());
}

/**
 * Adds whole days to a valid ISO `YYYY-MM-DD` date string via `core/dates.addDays`.
 * @param iso Base ISO date.
 * @param days Signed day offset.
 * @returns Shifted ISO date, or `iso` unchanged if invalid.
 */
export function addDaysIso(iso: string, days: number): string {
  return isIsoDate(iso) ? addDays(iso, days) : iso;
}

/**
 * Adds whole years to an ISO `YYYY-MM-DD` date string in UTC.
 * @param iso Base ISO date.
 * @param years Whole years to add.
 * @returns Shifted ISO date, or `iso` unchanged if invalid.
 */
export function addYearsIso(iso: string, years: number): string {
  if (!isIsoDate(iso)) return iso;
  const parsed = new Date(`${iso}T00:00:00.000Z`);
  parsed.setUTCFullYear(parsed.getUTCFullYear() + years);
  return parsed.toISOString().slice(0, ISO_DATE_LENGTH);
}

/**
 * Returns whole days between `startIso` and `endIso` via `core/dates.daysBetween`.
 * @param startIso Start ISO date.
 * @param endIso End ISO date.
 * @returns Signed whole-day difference, or `0` if either date is invalid.
 */
export function daysBetweenIso(startIso: string, endIso: string): number {
  return isIsoDate(startIso) && isIsoDate(endIso) ? daysBetween(startIso, endIso) : 0;
}

/**
 * Computes a compact deterministic FNV-1a hash key for localStorage and UIDs.
 * @param input Validated event input.
 * @returns Base-36 hash string.
 */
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
