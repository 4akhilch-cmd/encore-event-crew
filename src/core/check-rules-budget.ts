/**
 * @module core/check-rules-budget
 * Declarative rule-table entries (`{ code, severity, workstream, test }`)
 * for the `budget` workstream, re-exporting rule engine helpers and input rules.
 */
import { CORE_FORMAT, EVENT, MIN_CATERING_PER_GUEST } from '../config';
import { defineRule, evaluateRule, evaluateRuleTable, type RuleSpec } from './check-rule-engine';
import { formatInr, normaliseKey } from './text-utils';
import type { BudgetLine, EventInput } from './types';

export { defineRule, evaluateRule, evaluateRuleTable, type RuleSpec };
export { INPUT_RULES, LOW_BUDGET_PER_GUEST_RULE, SHORT_NOTICE_RULE } from './check-rules-input';

/** Sums all lines matching `targetCategory` case-insensitively. */
function sumCategory(lines: readonly BudgetLine[], targetCategory: string): number {
  const key = normaliseKey(targetCategory);
  return lines
    .filter((line) => normaliseKey(line.category) === key)
    .reduce((acc, line) => acc + line.amount, 0);
}

/** Checks for an empty budget category list. */
function testBudgetEmpty(_input: EventInput, lines: readonly BudgetLine[]): string | null {
  return lines.length > 0
    ? null
    : 'Budget split has no categories — include Catering, Contingency and core event lines.';
}

/** Checks for negative or non-finite rupee amounts. */
function testBudgetNegative(_input: EventInput, lines: readonly BudgetLine[]): string | null {
  const bad = lines.find((line) => !Number.isFinite(line.amount) || line.amount < 0);
  if (!bad) return null;
  const detail = Number.isFinite(bad.amount)
    ? `-₹${formatInr(Math.abs(bad.amount))}`
    : 'non-finite amount';
  return `Budget line "${bad.category}" is negative (${detail}) — every category must be ₹0 or more.`;
}

/** Checks whether budget lines add up to `input.budget` within tolerance. */
function testBudgetSumMismatch(input: EventInput, lines: readonly BudgetLine[]): string | null {
  if (lines.length === 0) return null;
  const sum = lines.reduce((acc, line) => acc + line.amount, 0);
  const diff = sum - input.budget;
  if (Number.isFinite(diff) && Math.abs(diff) <= EVENT.budgetToleranceRupees) {
    return null;
  }
  const direction = diff > 0 ? 'over' : 'under';
  const deltaText = Number.isFinite(diff) ? formatInr(Math.abs(diff)) : 'invalid';
  const sumText = Number.isFinite(sum) ? formatInr(sum) : 'invalid';
  return `Budget adds up to ₹${sumText} — ₹${deltaText} ${direction} your ₹${formatInr(input.budget)}.`;
}

/** Checks whether catering per guest meets the event-type minimum. */
function testCateringTooLow(input: EventInput, lines: readonly BudgetLine[]): string | null {
  if (lines.length === 0) return null;
  const safeGuests = Math.max(EVENT.minGuests, input.guests);
  const perGuest = sumCategory(lines, EVENT.cateringCategory) / safeGuests;
  const minimum = MIN_CATERING_PER_GUEST[input.eventType];
  if (perGuest >= minimum) return null;
  return `Catering allocates ₹${formatInr(Math.floor(perGuest))} per guest — a ${input.eventType} needs at least ₹${formatInr(minimum)} per guest (₹${formatInr(minimum * safeGuests)} total).`;
}

/** Checks whether contingency reserve is at least 5 % of total budget. */
function testNoContingency(input: EventInput, lines: readonly BudgetLine[]): string | null {
  if (lines.length === 0) return null;
  const contingency = sumCategory(lines, EVENT.contingencyCategory);
  if (contingency >= input.budget * EVENT.minContingencyShare) return null;
  const minRequired = Math.ceil(input.budget * EVENT.minContingencyShare);
  const pct =
    input.budget > 0
      ? String(Math.floor((Math.max(0, contingency) / input.budget) * CORE_FORMAT.percentScale))
      : '0';
  return `Contingency is ₹${formatInr(Math.max(0, contingency))} (${pct}%) — set aside at least 5% (₹${formatInr(minRequired)}) of ₹${formatInr(input.budget)}.`;
}

/** Checks for case-insensitive duplicate budget category names. */
function testBudgetDuplicate(_input: EventInput, lines: readonly BudgetLine[]): string | null {
  const seen = new Set<string>();
  for (const line of lines) {
    const key = normaliseKey(line.category);
    if (seen.has(key)) {
      return `Duplicate budget category "${line.category.trim()}" — combine repeated categories into one line.`;
    }
    seen.add(key);
  }
  return null;
}

/** Rule `BUDGET_EMPTY`: budget table must contain at least one category. */
export const BUDGET_EMPTY_RULE = defineRule('BUDGET_EMPTY', 'error', 'budget', testBudgetEmpty);

/** Rule `BUDGET_NEGATIVE`: every line amount must be finite and `>= 0`. */
export const BUDGET_NEGATIVE_RULE = defineRule(
  'BUDGET_NEGATIVE',
  'error',
  'budget',
  testBudgetNegative,
);

/** Rule `BUDGET_SUM_MISMATCH`: sum of lines must equal `input.budget` within tolerance. */
export const BUDGET_SUM_MISMATCH_RULE = defineRule(
  'BUDGET_SUM_MISMATCH',
  'error',
  'budget',
  testBudgetSumMismatch,
);

/** Rule `CATERING_TOO_LOW`: catering per guest must meet `MIN_CATERING_PER_GUEST[eventType]`. */
export const CATERING_TOO_LOW_RULE = defineRule(
  'CATERING_TOO_LOW',
  'error',
  'budget',
  testCateringTooLow,
);

/** Rule `NO_CONTINGENCY`: contingency reserve must be at least 5 % of total budget. */
export const NO_CONTINGENCY_RULE = defineRule(
  'NO_CONTINGENCY',
  'error',
  'budget',
  testNoContingency,
);

/** Rule `BUDGET_DUPLICATE_CATEGORY`: warns on case-insensitive duplicate category labels. */
export const BUDGET_DUPLICATE_CATEGORY_RULE = defineRule(
  'BUDGET_DUPLICATE_CATEGORY',
  'warning',
  'budget',
  testBudgetDuplicate,
);

/** Ordered declarative rule table for the `budget` workstream. */
export const BUDGET_RULES: readonly RuleSpec<readonly BudgetLine[]>[] = [
  BUDGET_EMPTY_RULE,
  BUDGET_NEGATIVE_RULE,
  BUDGET_SUM_MISMATCH_RULE,
  CATERING_TOO_LOW_RULE,
  NO_CONTINGENCY_RULE,
  BUDGET_DUPLICATE_CATEGORY_RULE,
];
