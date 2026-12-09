/**
 * @module core/repair-budget
 * Deterministic budget repair: drops negative/blank lines, merges duplicate
 * categories, enforces Catering and 5 % Contingency floors when affordable, and
 * rescales integer rupees so the last slot (`Contingency`) absorbs rounding.
 */
import { BUDGET_SHARES, EVENT, MIN_CATERING_PER_GUEST, REPAIR_CONFIG } from '../config';
import { canonicalCategory, formatInr, normaliseKey } from './text-utils';
import type { BudgetLine, EventInput } from './types';

interface WeightedSlot {
  readonly category: string;
  readonly floor: number;
  readonly weight: number;
  readonly note: string;
}

/**
 * Drops negative/invalid budget lines and merges case-insensitive duplicate categories.
 *
 * @param lines - Raw budget split lines from Workhorse.
 * @returns Non-negative, unique-category budget lines.
 */
function cleanAndMergeBudgetLines(lines: readonly BudgetLine[]): BudgetLine[] {
  const byKey = new Map<string, BudgetLine>();
  for (const line of lines) {
    const trimmed = line.category.trim();
    if (trimmed.length > 0 && Number.isFinite(line.amount) && line.amount >= 0) {
      const key = normaliseKey(trimmed);
      const existing = byKey.get(key);
      const prevNote = existing?.note ?? '';
      byKey.set(key, {
        category: existing ? existing.category : canonicalCategory(trimmed),
        amount: (existing ? existing.amount : 0) + line.amount,
        note: prevNote.length > 0 ? prevNote : line.note.trim(),
      });
    }
  }
  return [...byKey.values()];
}

/**
 * Builds seed budget lines from `BUDGET_SHARES` when draft lines are empty or all invalid.
 *
 * @param input - Sanitised event planning parameters.
 * @returns Seeded positive budget lines for `input.eventType`.
 */
function seedFromShares(input: EventInput): BudgetLine[] {
  return Object.entries(BUDGET_SHARES[input.eventType]).map(([category, share]) => ({
    category,
    amount: Math.round(input.budget * share),
    note: '',
  }));
}

/**
 * Ensures a non-empty budget note for repaired or synthesised lines.
 *
 * @param category - Canonical category name.
 * @param note - Existing trimmed note.
 * @param amount - Final integer rupee amount.
 * @param guests - Sanitised guest headcount.
 * @returns Non-empty descriptive note.
 */
function ensureBudgetNote(category: string, note: string, amount: number, guests: number): string {
  if (note.length > 0) {
    return note;
  }
  if (category === EVENT.contingencyCategory) {
    return '5%+ contingency buffer';
  }
  return `₹${formatInr(Math.round(amount / guests))} per guest`;
}

/**
 * Distributes `surplus` integer rupees across weighted slots; last slot absorbs rounding.
 *
 * @param slots - Ordered floor-and-weight descriptors.
 * @param surplus - Remaining budget above sum of floors (`>= 0`).
 * @param guests - Sanitised guest headcount.
 * @returns Final `BudgetLine` array summing to `sum(floors) + surplus`.
 */
function allocateWeightedSlots(
  slots: readonly WeightedSlot[],
  surplus: number,
  guests: number,
): BudgetLine[] {
  const totalWeight = slots.reduce((acc, s) => acc + s.weight, 0);
  let distributed = 0;
  return slots.map((slot, idx) => {
    const isLast = idx === slots.length - 1;
    const weightedShare = totalWeight > 0 ? Math.floor((surplus * slot.weight) / totalWeight) : 0;
    const extra = isLast ? surplus - distributed : weightedShare;
    distributed += extra;
    const amount = slot.floor + extra;
    return {
      category: slot.category,
      amount,
      note: ensureBudgetNote(slot.category, slot.note, amount, guests),
    };
  });
}

/**
 * Partitions merged budget lines into Catering, Contingency and capped extra categories.
 *
 * @param merged - Cleaned unique-category budget lines.
 * @returns Separated Catering, Contingency and remaining categories.
 */
function partitionBudgetLines(merged: readonly BudgetLine[]): {
  readonly catering: BudgetLine | undefined;
  readonly contingency: BudgetLine | undefined;
  readonly others: readonly BudgetLine[];
} {
  const catKey = normaliseKey(EVENT.cateringCategory);
  const contKey = normaliseKey(EVENT.contingencyCategory);
  const catering = merged.find((l) => normaliseKey(l.category) === catKey);
  const contingency = merged.find((l) => normaliseKey(l.category) === contKey);
  const maxOthers = EVENT.maxBudgetLines - REPAIR_CONFIG.reservedBudgetSlots;
  const others = merged
    .filter((l) => normaliseKey(l.category) !== catKey && normaliseKey(l.category) !== contKey)
    .slice(0, maxOthers);
  return { catering, contingency, others };
}

/**
 * Repairs a budget split so sums are exact, negatives vanish and floors hold when affordable.
 *
 * @param input - Sanitised event planning parameters.
 * @param lines - Draft budget split lines.
 * @returns Repaired `BudgetLine` array summing to `input.budget`.
 */
export function repairBudget(
  input: EventInput,
  lines: readonly BudgetLine[],
): readonly BudgetLine[] {
  const cleaned = cleanAndMergeBudgetLines(lines);
  const merged = cleaned.length > 0 ? cleaned : seedFromShares(input);
  const { catering, contingency, others } = partitionBudgetLines(merged);

  const minCatering = MIN_CATERING_PER_GUEST[input.eventType] * input.guests;
  const minContingency = Math.ceil(input.budget * EVENT.minContingencyShare);
  const affordable = minCatering + minContingency <= input.budget;
  const catFloor = affordable ? minCatering : 0;
  const contFloor = Math.min(input.budget, minContingency);
  const fallbackWeight =
    others.length > 0 && others.every((o) => o.amount === 0) ? REPAIR_CONFIG.defaultSlotWeight : 0;

  const slots: WeightedSlot[] = [
    {
      category: EVENT.cateringCategory,
      floor: catFloor,
      weight: affordable
        ? Math.max(0, (catering?.amount ?? 0) - catFloor)
        : Math.max(minCatering, catering?.amount ?? 0),
      note: catering?.note ?? '',
    },
    ...others.map((o) => ({
      category: o.category,
      floor: 0,
      weight: o.amount > 0 ? o.amount : fallbackWeight,
      note: o.note,
    })),
    {
      category: EVENT.contingencyCategory,
      floor: contFloor,
      weight: affordable ? Math.max(0, (contingency?.amount ?? 0) - contFloor) : 0,
      note: contingency?.note ?? '',
    },
  ];
  return allocateWeightedSlots(slots, input.budget - catFloor - contFloor, input.guests);
}
