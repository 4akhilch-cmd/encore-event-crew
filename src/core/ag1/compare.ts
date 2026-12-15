/**
 * @module core/ag1/compare
 * Pure side-by-side plan comparison and deterministic short plan ID generator
 * (`EN-XXXX-XXXX`, unambiguous 32-char alphabet without `0/O/1/I`).
 */
import { checkArtifact, checkInput } from '../checks';
import type { EventInput, FinalPlan } from '../types';
import { evaluatePlanHealth } from './health';

const ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Budget line diff between Plan A and Plan B. */
export interface CompareBudgetRow {
  readonly category: string;
  readonly amountA: number;
  readonly amountB: number;
  readonly delta: number;
}

/** Complete side-by-side comparison of two saved plans. */
export interface PlanComparison {
  readonly scheduleCountA: number;
  readonly scheduleCountB: number;
  readonly checklistCountA: number;
  readonly checklistCountB: number;
  readonly totalBudgetA: number;
  readonly totalBudgetB: number;
  readonly healthA: number;
  readonly healthB: number;
  readonly ruleErrorsA: number;
  readonly ruleErrorsB: number;
  readonly budgetRows: readonly CompareBudgetRow[];
}

function fnv1a(text: string): number {
  let hash = 2_166_136_261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

function encode4(seed: number): string {
  let val = seed >>> 0;
  let out = '';
  for (let i = 0; i < 4; i += 1) {
    out += ID_ALPHABET[val % ID_ALPHABET.length] ?? '2';
    val = Math.floor(val / ID_ALPHABET.length);
  }
  return out;
}

/**
 * Generates a deterministic readable short plan ID like `EN-7K4M-92QX`
 * from an `EventInput` and timestamp using an unambiguous 32-char alphabet.
 * @param input Event planning parameters.
 * @param timestampMs Epoch milliseconds.
 * @returns Short plan ID (`EN-XXXX-XXXX`).
 */
export function generatePlanId(input: EventInput, timestampMs: number): string {
  const key = JSON.stringify({
    e: input.eventType,
    d: input.eventDate,
    b: input.budget,
    g: input.guests,
    c: input.city ?? '',
    v: input.venue ?? '',
    t: timestampMs,
  });
  const h1 = fnv1a(key);
  const h2 = fnv1a(`${key}:${String(h1)}`);
  return `EN-${encode4(h1)}-${encode4(h2)}`;
}

function countRuleErrors(plan: FinalPlan): number {
  return [
    ...checkInput(plan.input),
    ...checkArtifact(plan.input, { workstream: 'schedule', items: plan.schedule }),
    ...checkArtifact(plan.input, { workstream: 'budget', lines: plan.budget }),
    ...checkArtifact(plan.input, { workstream: 'checklist', items: plan.checklist }),
  ].filter((i) => i.severity === 'error').length;
}

/**
 * Compares two `FinalPlan` instances across budget lines, schedule length,
 * rule errors, and health score.
 * @param planA First plan.
 * @param planB Second plan.
 * @returns Structured {@link PlanComparison}.
 */
export function comparePlans(planA: FinalPlan, planB: FinalPlan): PlanComparison {
  const mapA = new Map(planA.budget.map((l) => [l.category, l.amount]));
  const mapB = new Map(planB.budget.map((l) => [l.category, l.amount]));
  const categories = [...new Set([...mapA.keys(), ...mapB.keys()])];
  const budgetRows: CompareBudgetRow[] = categories.map((category) => {
    const amountA = mapA.get(category) ?? 0;
    const amountB = mapB.get(category) ?? 0;
    return { category, amountA, amountB, delta: amountB - amountA };
  });

  return {
    scheduleCountA: planA.schedule.length,
    scheduleCountB: planB.schedule.length,
    checklistCountA: planA.checklist.length,
    checklistCountB: planB.checklist.length,
    totalBudgetA: planA.budget.reduce((a, l) => a + l.amount, 0),
    totalBudgetB: planB.budget.reduce((a, l) => a + l.amount, 0),
    healthA: evaluatePlanHealth(planA).finalScore,
    healthB: evaluatePlanHealth(planB).finalScore,
    ruleErrorsA: countRuleErrors(planA),
    ruleErrorsB: countRuleErrors(planB),
    budgetRows,
  };
}
