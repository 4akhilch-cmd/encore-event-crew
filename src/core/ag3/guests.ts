/**
 * @module core/ag3/guests
 * F14 / R3 — Pure guest-list, RSVP headcount, 5% plate buffer, diet split,
 * catering comparison, CSV/WhatsApp import, wedding per-function headcounts,
 * and seating-ready CSV export.
 */
import type { FinalPlan } from '../types';

/** Which side invited the guest. */
export type GuestSide = 'bride' | 'groom' | 'host' | 'other';

/** Guest RSVP status. */
export type RsvpStatus = 'yes' | 'maybe' | 'no';

/** Dietary preference for Indian events. */
export type DietPreference = 'veg' | 'jain' | 'non-veg' | 'vegan';

/** Wedding functions tracked per guest in Guests 2.0. */
export const WEDDING_FUNCTIONS = ['haldi', 'mehendi', 'sangeet', 'wedding', 'reception'] as const;

/** Union of supported wedding function identifiers. */
export type WeddingFunction = (typeof WEDDING_FUNCTIONS)[number];

/** One guest entry stored per plan. */
export interface GuestRecord {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly side: GuestSide;
  readonly rsvp: RsvpStatus;
  readonly diet: DietPreference;
  readonly plusOnes: number;
  readonly functions?: readonly WeddingFunction[];
}

/** Headcount breakdown by diet (for confirmed + maybe guests). */
export interface DietCounts {
  readonly veg: number;
  readonly jain: number;
  readonly nonVeg: number;
  readonly vegan: number;
}

/** Per-function headcount and plate buffer for weddings. */
export interface FunctionHeadcount {
  readonly fn: WeddingFunction;
  readonly expectedHeads: number;
  readonly plateCount: number;
}

/** Computed RSVP headcounts, plate buffer, diet split, and catering delta. */
export interface GuestSummary {
  readonly totalEntries: number;
  readonly confirmedHeads: number;
  readonly maybeHeads: number;
  readonly declinedHeads: number;
  readonly expectedHeads: number;
  readonly plateCount: number;
  readonly perPlateCost: number;
  readonly cateringPlanAmount: number;
  readonly cateringEstimate: number;
  readonly cateringDiff: number;
  readonly dietCounts: DietCounts;
}

const MAYBE_WEIGHT = 0.5;
const PLATE_BUFFER_FACTOR = 1.05;
const DEFAULT_CATERING_SHARE = 0.3;
const MAX_BULK_NAMES = 200;
const DEFAULT_WEDDING_FNS: readonly WeddingFunction[] = ['wedding', 'reception'];
const VALID_SIDES = new Set<string>(['bride', 'groom', 'host', 'other']);
const VALID_RSVPS = new Set<string>(['yes', 'maybe', 'no']);
const VALID_DIETS = new Set<string>(['veg', 'jain', 'non-veg', 'vegan']);

/**
 * Derives the plan's catering line total and per-plate rupee cost.
 *
 * @param plan - Finished event plan.
 * @returns Catering budget amount and per-plate cost.
 */
export function deriveCateringRate(plan: FinalPlan): {
  readonly cateringPlanAmount: number;
  readonly perPlateCost: number;
} {
  const line = plan.budget.find((b) =>
    /cater|food|meal|din|buffet|refresh/i.test(`${b.category} ${b.note}`),
  );
  const cateringPlanAmount = line?.amount ?? Math.round(plan.input.budget * DEFAULT_CATERING_SHARE);
  const perPlateCost = Math.max(1, Math.round(cateringPlanAmount / Math.max(1, plan.input.guests)));
  return { cateringPlanAmount, perPlateCost };
}

/**
 * Computes confirmed heads, expected heads (confirmed + 50% maybes), 5% plate
 * buffer, diet split, and catering estimate vs plan budget.
 *
 * @param guests - Current guest list.
 * @param plan - Finished event plan.
 * @returns Deterministic {@link GuestSummary}.
 */
export function summarizeGuests(guests: readonly GuestRecord[], plan: FinalPlan): GuestSummary {
  let confirmedHeads = 0;
  let maybeHeads = 0;
  let declinedHeads = 0;
  let veg = 0;
  let jain = 0;
  let nonVeg = 0;
  let vegan = 0;

  for (const g of guests) {
    const heads = 1 + Math.max(0, Math.round(g.plusOnes));
    if (g.rsvp === 'yes') confirmedHeads += heads;
    else if (g.rsvp === 'maybe') maybeHeads += heads;
    else declinedHeads += heads;

    if (g.rsvp !== 'no') {
      if (g.diet === 'veg') veg += heads;
      else if (g.diet === 'jain') jain += heads;
      else if (g.diet === 'non-veg') nonVeg += heads;
      else vegan += heads;
    }
  }

  const expectedHeads = Math.round(confirmedHeads + maybeHeads * MAYBE_WEIGHT);
  const plateCount = expectedHeads > 0 ? Math.ceil(expectedHeads * PLATE_BUFFER_FACTOR) : 0;
  const { cateringPlanAmount, perPlateCost } = deriveCateringRate(plan);
  const cateringEstimate = expectedHeads * perPlateCost;

  return {
    totalEntries: guests.length,
    confirmedHeads,
    maybeHeads,
    declinedHeads,
    expectedHeads,
    plateCount,
    perPlateCost,
    cateringPlanAmount,
    cateringEstimate,
    cateringDiff: cateringEstimate - cateringPlanAmount,
    dietCounts: { veg, jain, nonVeg, vegan },
  };
}

/**
 * Computes expected heads and 5%-buffered plate counts for each wedding function.
 *
 * @param guests - Current guest list.
 * @returns Five {@link FunctionHeadcount} rows (Haldi through Reception).
 */
export function summarizeWeddingFunctions(
  guests: readonly GuestRecord[],
): readonly FunctionHeadcount[] {
  return WEDDING_FUNCTIONS.map((fn) => {
    let confirmed = 0;
    let maybe = 0;
    for (const g of guests) {
      const fns = g.functions ?? DEFAULT_WEDDING_FNS;
      if (!fns.includes(fn)) continue;
      const heads = 1 + Math.max(0, Math.round(g.plusOnes));
      if (g.rsvp === 'yes') confirmed += heads;
      else if (g.rsvp === 'maybe') maybe += heads;
    }
    const expectedHeads = Math.round(confirmed + maybe * MAYBE_WEIGHT);
    const plateCount = expectedHeads > 0 ? Math.ceil(expectedHeads * PLATE_BUFFER_FACTOR) : 0;
    return { fn, expectedHeads, plateCount };
  });
}

function parseSingleLine(line: string, id: string): GuestRecord | null {
  if (line.includes(',')) {
    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const name = cols[0] ?? '';
    if (!name || name.toLowerCase() === 'name') return null;
    const rawSide = (cols[2] ?? '').toLowerCase();
    const rawRsvp = (cols[3] ?? '').toLowerCase();
    const rawDiet = (cols[4] ?? '').toLowerCase();
    const plus = Number(cols[5] ?? '0');
    return {
      id,
      name: name.slice(0, 80),
      phone: (cols[1] ?? '').slice(0, 20),
      side: VALID_SIDES.has(rawSide) ? (rawSide as GuestSide) : 'host',
      rsvp: VALID_RSVPS.has(rawRsvp) ? (rawRsvp as RsvpStatus) : 'maybe',
      diet: VALID_DIETS.has(rawDiet) ? (rawDiet as DietPreference) : 'veg',
      plusOnes: Number.isFinite(plus) && plus > 0 ? Math.round(plus) : 0,
      functions: DEFAULT_WEDDING_FNS,
    };
  }
  const waMatch = /^(.+?)\s*[-:]\s*(\+?\d[\d\s-]{7,16})$/.exec(line);
  const name = (waMatch?.[1] ?? line).trim().slice(0, 80);
  const phone = (waMatch?.[2] ?? '').trim().slice(0, 20);
  return {
    id,
    name,
    phone,
    side: 'host',
    rsvp: 'maybe',
    diet: 'veg',
    plusOnes: 0,
    functions: DEFAULT_WEDDING_FNS,
  };
}

/**
 * Parses pasted plain names, WhatsApp lines (`Name - 98xxxxxx`), or CSV rows
 * (`Name,Phone,Side,RSVP,Diet,+1s`) into sanitized guest records.
 *
 * @param raw - Raw textarea contents.
 * @param nextId - ID generator callback.
 * @returns Array of {@link GuestRecord} entries.
 */
export function parseBulkGuestLines(raw: string, nextId: () => string): readonly GuestRecord[] {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .slice(0, MAX_BULK_NAMES);
  const out: GuestRecord[] = [];
  for (const line of lines) {
    const rec = parseSingleLine(line, nextId());
    if (rec) out.push(rec);
  }
  return out;
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/**
 * Exports the guest list as a seating-ready RFC 4180 CSV string.
 *
 * @param guests - Current guest list.
 * @param isWedding - Whether to include the Wedding Functions column.
 * @returns CSV text with header row.
 */
export function exportSeatingCsv(guests: readonly GuestRecord[], isWedding: boolean): string {
  const headers = isWedding
    ? ['Name', 'Phone', 'Side', 'RSVP', 'Diet', 'PlusOnes', 'TotalHeads', 'Functions']
    : ['Name', 'Phone', 'Side', 'RSVP', 'Diet', 'PlusOnes', 'TotalHeads'];
  const rows = [headers.join(',')];
  for (const g of guests) {
    const total = 1 + Math.max(0, Math.round(g.plusOnes));
    const cols = [
      g.name,
      g.phone,
      g.side,
      g.rsvp,
      g.diet,
      String(g.plusOnes),
      String(total),
      ...(isWedding ? [(g.functions ?? DEFAULT_WEDDING_FNS).join(' / ')] : []),
    ];
    rows.push(cols.map(escapeCsvCell).join(','));
  }
  return rows.join('\r\n');
}
