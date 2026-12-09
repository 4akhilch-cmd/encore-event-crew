/**
 * @module core/checks-budget
 * Pure individual budget and input-feasibility check functions backed by
 * {@link module:core/check-rules-budget}.
 */
import { evaluateRule, STATELESS_INPUT } from './check-rule-engine';
import {
  BUDGET_DUPLICATE_CATEGORY_RULE,
  BUDGET_EMPTY_RULE,
  BUDGET_NEGATIVE_RULE,
  BUDGET_SUM_MISMATCH_RULE,
  CATERING_TOO_LOW_RULE,
  LOW_BUDGET_PER_GUEST_RULE,
  NO_CONTINGENCY_RULE,
  SHORT_NOTICE_RULE,
} from './check-rules-budget';
import type { BudgetLine, EventInput, Issue } from './types';

/**
 * Rejects an empty budget table (`BUDGET_EMPTY`).
 *
 * @param lines - Budget split lines.
 * @returns `BUDGET_EMPTY` error issue or `null`.
 */
export function checkBudgetEmpty(lines: readonly BudgetLine[]): Issue | null {
  return evaluateRule(BUDGET_EMPTY_RULE, STATELESS_INPUT, lines);
}

/**
 * Rejects negative or non-finite budget amounts (`BUDGET_NEGATIVE`).
 *
 * @param lines - Budget split lines.
 * @returns `BUDGET_NEGATIVE` error issue or `null`.
 */
export function checkBudgetNegative(lines: readonly BudgetLine[]): Issue | null {
  return evaluateRule(BUDGET_NEGATIVE_RULE, STATELESS_INPUT, lines);
}

/**
 * Rejects a budget split whose sum differs from `input.budget` beyond tolerance (`BUDGET_SUM_MISMATCH`).
 *
 * @param input - Event planning parameters.
 * @param lines - Budget split lines.
 * @returns `BUDGET_SUM_MISMATCH` error issue or `null`.
 */
export function checkBudgetSumMismatch(
  input: EventInput,
  lines: readonly BudgetLine[],
): Issue | null {
  return evaluateRule(BUDGET_SUM_MISMATCH_RULE, input, lines);
}

/**
 * Rejects catering spend below `MIN_CATERING_PER_GUEST[eventType]` per guest (`CATERING_TOO_LOW`).
 *
 * @param input - Event planning parameters.
 * @param lines - Budget split lines.
 * @returns `CATERING_TOO_LOW` error issue or `null`.
 */
export function checkCateringTooLow(input: EventInput, lines: readonly BudgetLine[]): Issue | null {
  return evaluateRule(CATERING_TOO_LOW_RULE, input, lines);
}

/**
 * Rejects budgets with less than 5 % contingency reserve (`NO_CONTINGENCY`).
 *
 * @param input - Event planning parameters.
 * @param lines - Budget split lines.
 * @returns `NO_CONTINGENCY` error issue or `null`.
 */
export function checkNoContingency(input: EventInput, lines: readonly BudgetLine[]): Issue | null {
  return evaluateRule(NO_CONTINGENCY_RULE, input, lines);
}

/**
 * Warns when two budget lines repeat the same category case-insensitively (`BUDGET_DUPLICATE_CATEGORY`).
 *
 * @param lines - Budget split lines.
 * @returns `BUDGET_DUPLICATE_CATEGORY` warning issue or `null`.
 */
export function checkBudgetDuplicateCategory(lines: readonly BudgetLine[]): Issue | null {
  return evaluateRule(BUDGET_DUPLICATE_CATEGORY_RULE, STATELESS_INPUT, lines);
}

/**
 * Warns when the event is fewer than `EVENT.shortNoticeDays` away (`SHORT_NOTICE`).
 *
 * @param input - Event planning parameters.
 * @returns `SHORT_NOTICE` warning issue or `null`.
 */
export function checkShortNotice(input: EventInput): Issue | null {
  return evaluateRule(SHORT_NOTICE_RULE, input, input);
}

/**
 * Warns when total budget per guest cannot comfortably support baseline catering (`LOW_BUDGET_PER_GUEST`).
 *
 * @param input - Event planning parameters.
 * @returns `LOW_BUDGET_PER_GUEST` warning issue or `null`.
 */
export function checkLowBudgetPerGuest(input: EventInput): Issue | null {
  return evaluateRule(LOW_BUDGET_PER_GUEST_RULE, input, input);
}
