/**
 * @module core/check-rule-engine
 * Shared declarative `RuleSpec` type, rule builder, and rule-table evaluators
 * used by all deterministic Devil's Advocate check modules.
 */
import { CORE_TIME, EVENT } from '../config';
import type { EventInput, Issue, Workstream } from './types';

/** Declarative specification of one deterministic Devil's Advocate rule. */
export interface RuleSpec<TPayload> {
  readonly code: string;
  readonly severity: 'error' | 'warning';
  readonly workstream: Workstream;
  readonly test: (input: EventInput, payload: TPayload) => string | null;
}

/** Placeholder `EventInput` passed to stateless rules that inspect only their payload. */
export const STATELESS_INPUT: EventInput = {
  eventType: 'other',
  today: CORE_TIME.fallbackToday,
  eventDate: CORE_TIME.fallbackToday,
  budget: EVENT.minBudget,
  guests: EVENT.minGuests,
};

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
