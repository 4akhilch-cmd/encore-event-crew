/**
 * @module core/ag3/vendors
 * F13 — Vendor categories, quote tracker math (Crew estimate vs Quoted,
 * over/under per line, total quoted so far), and budget-line matching.
 */
import type { BudgetLine, FinalPlan } from '../types';

/** Supported Nominatim vendor search categories. */
export const VENDOR_CATEGORIES = [
  'caterer',
  'banquet hall',
  'decorator',
  'photographer',
  'DJ',
  'wedding planner',
] as const;

/** Union of supported vendor category strings. */
export type VendorCategory = (typeof VENDOR_CATEGORIES)[number];

/** One verified nearby place returned by `/api/vendors`. */
export interface VendorPlace {
  readonly name: string;
  readonly area: string;
  readonly lat: number;
  readonly lon: number;
  readonly osmUrl: string;
}

/** Response shape returned by `/api/vendors`. */
export interface VendorsResponse {
  readonly vendors: readonly VendorPlace[];
  readonly unmatchedTerms?: readonly string[];
}

/**
 * Builds a Google Maps pin URL for a vendor place.
 *
 * @param place - Vendor coordinates.
 * @returns Encoded Google Maps search URL.
 */
export function buildGoogleMapsUrl(place: Pick<VendorPlace, 'lat' | 'lon'>): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${String(place.lat)},${String(place.lon)}`)}`;
}

/** One budget line enriched with optional user-entered vendor quote. */
export interface QuoteLineStatus {
  readonly category: string;
  readonly planned: number;
  readonly quoted: number | null;
  readonly badge: 'Crew estimate' | 'Quoted';
  readonly diff: number;
}

/** Aggregated quote-tracker summary across all budget lines. */
export interface QuoteTrackerSummary {
  readonly lines: readonly QuoteLineStatus[];
  readonly totalPlanned: number;
  readonly totalQuotedSoFar: number;
  readonly quotedCount: number;
  readonly projectedTotal: number;
  readonly projectedDiff: number;
}

const CATEGORY_PATTERNS: Readonly<Record<VendorCategory, RegExp>> = {
  caterer: /cater|food|meal|buffet|din/i,
  'banquet hall': /venue|hall|lawn|banquet|space/i,
  decorator: /decor|floral|light|stage/i,
  photographer: /photo|video|camera/i,
  DJ: /dj|music|sound|audio|band/i,
  'wedding planner': /plan|coord|event|misc/i,
};

const DEFAULT_VENDOR_BUDGET_SHARE = 0.2;

/**
 * Finds the best matching budget amount in `plan` for a vendor category.
 *
 * @param plan - Finished event plan.
 * @param category - Vendor category.
 * @returns Matching budget line amount in whole rupees.
 */
export function budgetAmountForCategory(plan: FinalPlan, category: VendorCategory): number {
  const pattern = CATEGORY_PATTERNS[category];
  const hit = plan.budget.find((line) => pattern.test(`${line.category} ${line.note}`));
  return hit ? hit.amount : Math.round(plan.input.budget * DEFAULT_VENDOR_BUDGET_SHARE);
}

/**
 * Computes per-line and aggregate quote-tracker metrics against the plan's budget.
 *
 * @param budget - Plan budget lines.
 * @param quotes - Map of budget category name to quoted ₹ amount.
 * @returns Deterministic {@link QuoteTrackerSummary}.
 */
export function summarizeQuotes(
  budget: readonly BudgetLine[],
  quotes: Readonly<Record<string, number>>,
): QuoteTrackerSummary {
  let totalPlanned = 0;
  let totalQuotedSoFar = 0;
  let quotedCount = 0;
  let projectedTotal = 0;

  const lines: QuoteLineStatus[] = budget.map((line) => {
    totalPlanned += line.amount;
    const raw = quotes[line.category];
    const hasQuote = typeof raw === 'number' && Number.isFinite(raw) && raw > 0;
    const quoted = hasQuote ? Math.round(raw) : null;
    if (quoted !== null) {
      totalQuotedSoFar += quoted;
      quotedCount += 1;
      projectedTotal += quoted;
    } else {
      projectedTotal += line.amount;
    }
    return {
      category: line.category,
      planned: line.amount,
      quoted,
      badge: quoted !== null ? 'Quoted' : 'Crew estimate',
      diff: quoted !== null ? quoted - line.amount : 0,
    };
  });

  return {
    lines,
    totalPlanned,
    totalQuotedSoFar,
    quotedCount,
    projectedTotal,
    projectedDiff: projectedTotal - totalPlanned,
  };
}
