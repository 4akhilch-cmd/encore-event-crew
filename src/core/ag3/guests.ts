/**
 * @module core/ag3/guests
 * F14 — Pure guest-list, RSVP headcount, 5% plate buffer, diet split, and
 * catering cost comparison math for Encore's "Guests" tab.
 */
import type { FinalPlan } from '../types';

/** Which side invited the guest. */
export type GuestSide = 'bride' | 'groom' | 'host' | 'other';

/** Guest RSVP status. */
export type RsvpStatus = 'yes' | 'maybe' | 'no';

/** Dietary preference for Indian events. */
export type DietPreference = 'veg' | 'jain' | 'non-veg' | 'vegan';

/** One guest entry stored per plan. */
export interface GuestRecord {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly side: GuestSide;
  readonly rsvp: RsvpStatus;
  readonly diet: DietPreference;
  readonly plusOnes: number;
}

/** Headcount breakdown by diet (for confirmed + maybe guests). */
export interface DietCounts {
  readonly veg: number;
  readonly jain: number;
  readonly nonVeg: number;
  readonly vegan: number;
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
 * Parses a multi-line bulk paste (one guest name per line) into guest records.
 *
 * @param raw - Raw textarea contents.
 * @param nextId - ID generator callback.
 * @returns Array of sanitized {@link GuestRecord} entries.
 */
export function parseBulkGuestLines(raw: string, nextId: () => string): readonly GuestRecord[] {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .slice(0, MAX_BULK_NAMES);
  return lines.map((name) => ({
    id: nextId(),
    name: name.slice(0, 80),
    phone: '',
    side: 'host',
    rsvp: 'maybe',
    diet: 'veg',
    plusOnes: 0,
  }));
}
