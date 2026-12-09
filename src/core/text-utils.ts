/**
 * @module core/text-utils
 * Shared INR currency formatting and case-insensitive key normalisation used
 * across baseline planning, Devil's Advocate rule checks and auto-repair.
 */
import { CORE_FORMAT, EVENT } from '../config';

const INR_FORMATTER = new Intl.NumberFormat(CORE_FORMAT.locale);

/**
 * Formats an integer rupee amount with `en-IN` lakh/crore grouping.
 *
 * @param amount - Rupee value to round and format.
 * @returns Formatted numeral string without currency prefix (e.g. `"6,00,000"`).
 */
export function formatInr(amount: number): string {
  return INR_FORMATTER.format(Math.round(amount));
}

/**
 * Normalises free text for case-insensitive, whitespace-tolerant comparisons.
 *
 * @param value - Raw category, milestone title or checklist text.
 * @returns Lowercased, trimmed string with internal runs of whitespace collapsed.
 */
export function normaliseKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Maps Catering and Contingency variants to canonical labels while preserving custom names.
 *
 * @param trimmed - Non-empty trimmed category name.
 * @returns Canonical `Catering`/`Contingency` string or `trimmed`.
 */
export function canonicalCategory(trimmed: string): string {
  const key = normaliseKey(trimmed);
  if (key === normaliseKey(EVENT.cateringCategory)) {
    return EVENT.cateringCategory;
  }
  if (key === normaliseKey(EVENT.contingencyCategory)) {
    return EVENT.contingencyCategory;
  }
  return trimmed;
}
