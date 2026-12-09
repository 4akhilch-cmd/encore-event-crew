/**
 * @module core/checks
 * Deterministic Devil's Advocate rule engine backed by declarative `RuleSpec`
 * tables (`BUDGET_RULES`, `SCHEDULE_RULES`, `CHECKLIST_RULES`, `INPUT_RULES`).
 * Exports both the rule tables and individual pure rule functions.
 */
import { CORE_TIME, EVENT } from '../config';
import {
  BUDGET_DUPLICATE_CATEGORY_RULE,
  BUDGET_EMPTY_RULE,
  BUDGET_NEGATIVE_RULE,
  BUDGET_RULES,
  BUDGET_SUM_MISMATCH_RULE,
  CATERING_TOO_LOW_RULE,
  evaluateRule,
  evaluateRuleTable,
  INPUT_RULES,
  LOW_BUDGET_PER_GUEST_RULE,
  NO_CONTINGENCY_RULE,
  SHORT_NOTICE_RULE,
  type RuleSpec,
} from './check-rules-budget';
import {
  CHECKLIST_DUE_AFTER_EVENT_RULE,
  CHECKLIST_DUPLICATE_RULE,
  CHECKLIST_IN_PAST_RULE,
  CHECKLIST_RULES,
  CHECKLIST_TOO_SHORT_RULE,
  SCHEDULE_AFTER_EVENT_RULE,
  SCHEDULE_BAD_DATE_RULE,
  SCHEDULE_IN_PAST_RULE,
  SCHEDULE_NO_EVENT_DAY_RULE,
  SCHEDULE_RULES,
  SCHEDULE_TOO_SHORT_RULE,
  SCHEDULE_UNORDERED_RULE,
} from './check-rules-timeline';
import type { Artifact, BudgetLine, ChecklistItem, EventInput, Issue, ScheduleItem } from './types';

export { BUDGET_RULES, CHECKLIST_RULES, INPUT_RULES, SCHEDULE_RULES, type RuleSpec };

const STATELESS_INPUT: EventInput = {
  eventType: 'other',
  today: CORE_TIME.fallbackToday,
  eventDate: CORE_TIME.fallbackToday,
  budget: EVENT.minBudget,
  guests: EVENT.minGuests,
};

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
 * Rejects schedules with fewer than `EVENT.minScheduleItems` milestones (`SCHEDULE_TOO_SHORT`).
 *
 * @param items - Schedule milestones.
 * @returns `SCHEDULE_TOO_SHORT` error issue or `null`.
 */
export function checkScheduleTooShort(items: readonly ScheduleItem[]): Issue | null {
  return evaluateRule(SCHEDULE_TOO_SHORT_RULE, STATELESS_INPUT, items);
}

/**
 * Rejects schedule items whose `date` is not a valid ISO calendar date (`SCHEDULE_BAD_DATE`).
 *
 * @param items - Schedule milestones.
 * @returns `SCHEDULE_BAD_DATE` error issue or `null`.
 */
export function checkScheduleBadDate(items: readonly ScheduleItem[]): Issue | null {
  return evaluateRule(SCHEDULE_BAD_DATE_RULE, STATELESS_INPUT, items);
}

/**
 * Rejects schedule milestones dated earlier than `input.today` (`SCHEDULE_IN_PAST`).
 *
 * @param input - Event planning parameters.
 * @param items - Schedule milestones.
 * @returns `SCHEDULE_IN_PAST` error issue or `null`.
 */
export function checkScheduleInPast(
  input: EventInput,
  items: readonly ScheduleItem[],
): Issue | null {
  return evaluateRule(SCHEDULE_IN_PAST_RULE, input, items);
}

/**
 * Rejects schedule milestones dated after `input.eventDate` (`SCHEDULE_AFTER_EVENT`).
 *
 * @param input - Event planning parameters.
 * @param items - Schedule milestones.
 * @returns `SCHEDULE_AFTER_EVENT` error issue or `null`.
 */
export function checkScheduleAfterEvent(
  input: EventInput,
  items: readonly ScheduleItem[],
): Issue | null {
  return evaluateRule(SCHEDULE_AFTER_EVENT_RULE, input, items);
}

/**
 * Warns when schedule milestones are not sorted chronologically (`SCHEDULE_UNORDERED`).
 *
 * @param items - Schedule milestones.
 * @returns `SCHEDULE_UNORDERED` warning issue or `null`.
 */
export function checkScheduleUnordered(items: readonly ScheduleItem[]): Issue | null {
  return evaluateRule(SCHEDULE_UNORDERED_RULE, STATELESS_INPUT, items);
}

/**
 * Rejects schedules missing an event-day milestone on `input.eventDate` (`SCHEDULE_NO_EVENT_DAY`).
 *
 * @param input - Event planning parameters.
 * @param items - Schedule milestones.
 * @returns `SCHEDULE_NO_EVENT_DAY` error issue or `null`.
 */
export function checkScheduleNoEventDay(
  input: EventInput,
  items: readonly ScheduleItem[],
): Issue | null {
  return evaluateRule(SCHEDULE_NO_EVENT_DAY_RULE, input, items);
}

/**
 * Rejects checklists with fewer than `EVENT.minChecklistItems` tasks (`CHECKLIST_TOO_SHORT`).
 *
 * @param items - Checklist items.
 * @returns `CHECKLIST_TOO_SHORT` error issue or `null`.
 */
export function checkChecklistTooShort(items: readonly ChecklistItem[]): Issue | null {
  return evaluateRule(CHECKLIST_TOO_SHORT_RULE, STATELESS_INPUT, items);
}

/**
 * Rejects checklist items due before `input.today` or with malformed dates (`CHECKLIST_IN_PAST`).
 *
 * @param input - Event planning parameters.
 * @param items - Checklist items.
 * @returns `CHECKLIST_IN_PAST` error issue or `null`.
 */
export function checkChecklistInPast(
  input: EventInput,
  items: readonly ChecklistItem[],
): Issue | null {
  return evaluateRule(CHECKLIST_IN_PAST_RULE, input, items);
}

/**
 * Rejects checklist items due after `input.eventDate` (`CHECKLIST_DUE_AFTER_EVENT`).
 *
 * @param input - Event planning parameters.
 * @param items - Checklist items.
 * @returns `CHECKLIST_DUE_AFTER_EVENT` error issue or `null`.
 */
export function checkChecklistDueAfterEvent(
  input: EventInput,
  items: readonly ChecklistItem[],
): Issue | null {
  return evaluateRule(CHECKLIST_DUE_AFTER_EVENT_RULE, input, items);
}

/**
 * Warns when checklist items contain case-insensitive duplicate text (`CHECKLIST_DUPLICATE`).
 *
 * @param items - Checklist items.
 * @returns `CHECKLIST_DUPLICATE` warning issue or `null`.
 */
export function checkChecklistDuplicate(items: readonly ChecklistItem[]): Issue | null {
  return evaluateRule(CHECKLIST_DUPLICATE_RULE, STATELESS_INPUT, items);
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

/**
 * Runs the declarative rule table applicable to a single deliverable `artifact`.
 *
 * @param input - Event planning parameters.
 * @param artifact - Draft schedule, budget or checklist deliverable.
 * @returns Ordered list of triggered Devil's Advocate issues.
 */
export function checkArtifact(input: EventInput, artifact: Artifact): Issue[] {
  if (artifact.workstream === 'budget') {
    return evaluateRuleTable(BUDGET_RULES, input, artifact.lines);
  }
  if (artifact.workstream === 'schedule') {
    return evaluateRuleTable(SCHEDULE_RULES, input, artifact.items);
  }
  return evaluateRuleTable(CHECKLIST_RULES, input, artifact.items);
}

/**
 * Evaluates input-level feasibility warnings (`SHORT_NOTICE`, `LOW_BUDGET_PER_GUEST`).
 *
 * @param input - Event planning parameters.
 * @returns Ordered list of triggered input warnings.
 */
export function checkInput(input: EventInput): Issue[] {
  return evaluateRuleTable(INPUT_RULES, input, input);
}

/**
 * Checks whether any issue in `issues` has `severity === 'error'`.
 *
 * @param issues - Issues returned by rules and/or the AI critic.
 * @returns `true` if at least one error-severity issue is present.
 */
export function hasErrors(issues: readonly Issue[]): boolean {
  return issues.some((issue) => issue.severity === 'error');
}
