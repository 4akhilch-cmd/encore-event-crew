/**
 * @module core/checks
 * Deterministic Devil's Advocate rule engine backed by declarative `RuleSpec`
 * tables (`BUDGET_RULES`, `SCHEDULE_RULES`, `CHECKLIST_RULES`, `INPUT_RULES`).
 * Exports both the rule tables and individual pure rule functions.
 */
import { evaluateRuleTable, type RuleSpec } from './check-rule-engine';
import { BUDGET_RULES, INPUT_RULES } from './check-rules-budget';
import { CHECKLIST_RULES } from './check-rules-checklist';
import { SCHEDULE_RULES } from './check-rules-schedule';
import type { Artifact, EventInput, Issue } from './types';

export { BUDGET_RULES, CHECKLIST_RULES, INPUT_RULES, SCHEDULE_RULES, type RuleSpec };
export {
  checkBudgetDuplicateCategory,
  checkBudgetEmpty,
  checkBudgetNegative,
  checkBudgetSumMismatch,
  checkCateringTooLow,
  checkLowBudgetPerGuest,
  checkNoContingency,
  checkShortNotice,
} from './checks-budget';
export {
  checkChecklistDueAfterEvent,
  checkChecklistDuplicate,
  checkChecklistInPast,
  checkChecklistTooShort,
  checkScheduleAfterEvent,
  checkScheduleBadDate,
  checkScheduleInPast,
  checkScheduleNoEventDay,
  checkScheduleTooShort,
  checkScheduleUnordered,
} from './checks-timeline';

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
