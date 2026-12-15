/**
 * @module core/ag1/rebalance
 * Pure lock-and-rebalance budget editor logic using largest-remainder integer
 * rounding, core Catering/Contingency floors, instant rule re-checks, and a
 * bounded 20-state Undo/Redo history stack.
 */
import { EVENT, MIN_CATERING_PER_GUEST } from '../../config';
import { checkArtifact } from '../checks';
import { formatInr, normaliseKey } from '../text-utils';
import type { BudgetLine, EventInput, Issue } from '../types';

/** Maximum number of states retained in Undo/Redo history. */
export const MAX_HISTORY_STATES = 20;

/** Parameters for a single lock-and-rebalance operation. */
export interface RebalanceRequest {
  readonly input: EventInput;
  readonly lines: readonly BudgetLine[];
  readonly locked: ReadonlySet<number>;
  readonly index: number;
  readonly nextAmount: number;
}

/** Result of attempting to rebalance a budget after editing one line. */
export interface RebalanceResult {
  readonly ok: boolean;
  readonly lines: readonly BudgetLine[];
  readonly issues: readonly Issue[];
  readonly error?: string;
}

/**
 * Computes the deterministic minimum rupee floor for a budget category using
 * `EVENT` and `MIN_CATERING_PER_GUEST` thresholds from `src/config.ts`.
 * @param input Event planning parameters.
 * @param category Budget category name.
 * @returns Minimum whole-rupee floor (`>= 0`).
 */
export function getCategoryFloor(input: EventInput, category: string): number {
  const key = normaliseKey(category);
  const minContingency = Math.ceil(input.budget * EVENT.minContingencyShare);
  const minCatering = MIN_CATERING_PER_GUEST[input.eventType] * input.guests;
  if (key === normaliseKey(EVENT.contingencyCategory)) {
    return Math.min(input.budget, minContingency);
  }
  if (key === normaliseKey(EVENT.cateringCategory)) {
    return minCatering + minContingency <= input.budget ? minCatering : 0;
  }
  return 0;
}

/**
 * Distributes `total` whole rupees across `weights` using largest-remainder
 * (Hamilton) rounding so the integer outputs sum to `total` exactly.
 * @param total Non-negative integer rupees to distribute.
 * @param weights Non-negative proportional weights.
 * @returns Array of non-negative integers summing to `total`.
 */
export function largestRemainderSplit(total: number, weights: readonly number[]): number[] {
  if (weights.length === 0) return [];
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const items = weights.map((w, idx) => {
    const share = weightSum > 0 ? (total * w) / weightSum : total / weights.length;
    const floor = Math.floor(share);
    return { idx, floor, frac: share - floor };
  });
  const remainder = total - items.reduce((a, it) => a + it.floor, 0);
  const byFrac = [...items].sort((a, b) => b.frac - a.frac || a.idx - b.idx);
  const extraSet = new Set(byFrac.slice(0, remainder).map((it) => it.idx));
  return items.map((it) => it.floor + (extraSet.has(it.idx) ? 1 : 0));
}

function fail(input: EventInput, lines: readonly BudgetLine[], error: string): RebalanceResult {
  return {
    ok: false,
    lines,
    issues: checkArtifact(input, { workstream: 'budget', lines }),
    error,
  };
}

interface UnlockedSlot {
  readonly index: number;
  readonly line: BudgetLine;
  readonly floor: number;
}

function distributeToUnlocked(
  req: RebalanceRequest,
  desired: number,
  slots: readonly UnlockedSlot[],
  maxAllowed: number,
): RebalanceResult {
  const surplus = maxAllowed - desired;
  const weights = slots.map((s) => Math.max(0, s.line.amount - s.floor));
  const extras = largestRemainderSplit(surplus, weights);
  const nextAmountByIndex = new Map<number, number>([[req.index, desired]]);
  slots.forEach((slot, pos) => {
    nextAmountByIndex.set(slot.index, slot.floor + (extras.at(pos) ?? 0));
  });
  const nextLines = req.lines.map((line, i) => {
    const amount = nextAmountByIndex.get(i);
    return amount === undefined ? line : { ...line, amount };
  });
  return {
    ok: true,
    lines: nextLines,
    issues: checkArtifact(req.input, { workstream: 'budget', lines: nextLines }),
  };
}

/**
 * Updates one unlocked budget line and proportionally rebalances all other
 * unlocked lines so the sum equals `input.budget` in whole rupees while
 * honouring core floors. Refuses cleanly if constraints make it impossible.
 * @param req Input, current lines, locked indices, target index, and new amount.
 * @returns Success with rebalanced lines + rule issues, or refusal with red-pen message.
 */
export function rebalanceBudget(req: RebalanceRequest): RebalanceResult {
  const { input, lines, locked, index } = req;
  const target = lines[index];
  if (!target) return fail(input, lines, 'Invalid budget line.');
  if (locked.has(index))
    return fail(input, lines, `${target.category} is locked — unlock it first.`);

  const desired = Math.round(req.nextAmount);
  const targetFloor = getCategoryFloor(input, target.category);
  if (!Number.isFinite(desired) || desired < targetFloor) {
    return fail(
      input,
      lines,
      `${target.category} cannot go below its minimum floor of ₹${formatInr(targetFloor)}.`,
    );
  }
  const slots: UnlockedSlot[] = lines
    .map((line, i) => ({ index: i, line, floor: getCategoryFloor(input, line.category) }))
    .filter((s) => s.index !== index && !locked.has(s.index));
  if (slots.length === 0) {
    if (desired === target.amount) {
      return { ok: true, lines, issues: checkArtifact(input, { workstream: 'budget', lines }) };
    }
    return fail(
      input,
      lines,
      `Unlock at least one other category so the total stays at ₹${formatInr(input.budget)}.`,
    );
  }
  const lockedSum = lines.reduce((acc, l, i) => (locked.has(i) ? acc + l.amount : acc), 0);
  const maxAllowed = input.budget - lockedSum - slots.reduce((a, s) => a + s.floor, 0);
  if (desired > maxAllowed) {
    return fail(
      input,
      lines,
      `Max for ${target.category} is ₹${formatInr(Math.max(0, maxAllowed))} given locked lines and minimum floors.`,
    );
  }
  return distributeToUnlocked(req, desired, slots, maxAllowed);
}

/** Immutable bounded Undo/Redo state snapshot. */
export interface BudgetHistory {
  readonly past: readonly (readonly BudgetLine[])[];
  readonly present: readonly BudgetLine[];
  readonly future: readonly (readonly BudgetLine[])[];
}

/** Creates a fresh history stack seeded with the crew's initial budget lines. */
export function createBudgetHistory(initial: readonly BudgetLine[]): BudgetHistory {
  return { past: [], present: initial, future: [] };
}

/** Pushes a new budget state, trimming history to `MAX_HISTORY_STATES` entries. */
export function pushBudgetState(
  history: BudgetHistory,
  next: readonly BudgetLine[],
): BudgetHistory {
  const past = [...history.past, history.present].slice(-MAX_HISTORY_STATES);
  return { past, present: next, future: [] };
}

/** Steps backward one state if available. */
export function undoBudgetState(history: BudgetHistory): BudgetHistory {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  if (!previous) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future].slice(0, MAX_HISTORY_STATES),
  };
}

/** Steps forward one state if available. */
export function redoBudgetState(history: BudgetHistory): BudgetHistory {
  const [next, ...rest] = history.future;
  if (!next) return history;
  return {
    past: [...history.past, history.present].slice(-MAX_HISTORY_STATES),
    present: next,
    future: rest,
  };
}
