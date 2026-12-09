/**
 * @module core/check-rules-budget
 * Declarative rule-table entries (`{ code, severity, workstream, test }`) and
 * shared rule-table evaluators for budget and input feasibility checks.
 */
import { BUDGET_SHARES, CORE_FORMAT, EVENT, MIN_CATERING_PER_GUEST } from '../config';
import { daysBetween, isIsoDate } from './dates';
import { formatInr, normaliseKey } from './text-utils';
import type { BudgetLine, EventInput, Issue, Workstream } from './types';

/** Declarative specification of one deterministic Devil's Advocate rule. */
export interface RuleSpec<TPayload> {
  readonly code: string;
  readonly severity: 'error' | 'warning';
  readonly workstream: Workstream;
  readonly test: (input: EventInput, payload: TPayload) => string | null;
}

/**
 * Constructs a typed `RuleSpec` entry for a workstream rule table.
 *
 * @param code - Stable machine-readable rule identifier.
 * @param severity - `'error'` (forces send-back/repair) or `'warning'`.
 * @param workstream - Target workstream associated with the issue.
 * @param test - Pure predicate returning a human message when violated or `null`.
 * @returns Immutable `RuleSpec` descriptor.
 */
export function defineRule<TPayload>(
  code: string,
  severity: 'error' | 'warning',
  workstream: Workstream,
  test: (input: EventInput, payload: TPayload) => string | null,
): RuleSpec<TPayload> {
  return { code, severity, workstream, test };
}

/**
 * Evaluates a single `RuleSpec` into an `Issue` or `null`.
 *
 * @param rule - Declarative rule specification.
 * @param input - Event planning parameters.
 * @param payload - Workstream lines, items or input payload.
 * @returns Populated `Issue` when violated, otherwise `null`.
 */
export function evaluateRule<TPayload>(
  rule: RuleSpec<TPayload>,
  input: EventInput,
  payload: TPayload,
): Issue | null {
  const message = rule.test(input, payload);
  if (message === null) {
    return null;
  }
  return {
    code: rule.code,
    severity: rule.severity,
    workstream: rule.workstream,
    message,
  };
}

/**
 * Evaluates an ordered table of `RuleSpec` entries and collects all triggered issues.
 *
 * @param table - Array of declarative rules for one workstream or input.
 * @param input - Event planning parameters.
 * @param payload - Workstream payload under inspection.
 * @returns Ordered array of `Issue` objects for every rule that triggered.
 */
export function evaluateRuleTable<TPayload>(
  table: readonly RuleSpec<TPayload>[],
  input: EventInput,
  payload: TPayload,
): Issue[] {
  const issues: Issue[] = [];
  for (const rule of table) {
    const issue = evaluateRule(rule, input, payload);
    if (issue !== null) {
      issues.push(issue);
    }
  }
  return issues;
}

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

/** Checks whether the event is under `EVENT.shortNoticeDays` away. */
function testShortNotice(input: EventInput): string | null {
  if (!isIsoDate(input.today) || !isIsoDate(input.eventDate)) return null;
  const days = daysBetween(input.today, input.eventDate);
  if (days >= EVENT.shortNoticeDays) return null;
  const clamped = Math.max(0, days);
  return `Short notice: only ${String(clamped)} day${clamped === 1 ? '' : 's'} until your ${input.eventType} (under ${String(EVENT.shortNoticeDays)} days).`;
}

/** Checks whether total budget per guest can comfortably support baseline catering. */
function testLowBudgetPerGuest(input: EventInput): string | null {
  const perGuest = input.budget / Math.max(EVENT.minGuests, input.guests);
  const minCatering = MIN_CATERING_PER_GUEST[input.eventType];
  const recommended = Math.ceil(minCatering / BUDGET_SHARES[input.eventType].Catering);
  if (perGuest >= recommended) return null;
  return `Budget averages ₹${formatInr(Math.floor(perGuest))} per guest — tight for a ${input.eventType} (recommend ≥₹${formatInr(recommended)} per guest so catering meets ₹${formatInr(minCatering)}/guest).`;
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

/** Rule `SHORT_NOTICE`: warns when event date is under `EVENT.shortNoticeDays` away. */
export const SHORT_NOTICE_RULE = defineRule('SHORT_NOTICE', 'warning', 'schedule', testShortNotice);

/** Rule `LOW_BUDGET_PER_GUEST`: warns when total budget per guest squeezes baseline catering. */
export const LOW_BUDGET_PER_GUEST_RULE = defineRule(
  'LOW_BUDGET_PER_GUEST',
  'warning',
  'budget',
  testLowBudgetPerGuest,
);

/** Ordered declarative rule table for `EventInput` feasibility warnings. */
export const INPUT_RULES: readonly RuleSpec<EventInput>[] = [
  SHORT_NOTICE_RULE,
  LOW_BUDGET_PER_GUEST_RULE,
];
