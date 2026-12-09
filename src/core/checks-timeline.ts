/**
 * @module core/checks-timeline
 * Pure individual schedule and checklist check functions backed by
 * {@link module:core/check-rules-schedule} and {@link module:core/check-rules-checklist}.
 */
import { evaluateRule, STATELESS_INPUT } from './check-rule-engine';
import {
  CHECKLIST_DUE_AFTER_EVENT_RULE,
  CHECKLIST_DUPLICATE_RULE,
  CHECKLIST_IN_PAST_RULE,
  CHECKLIST_TOO_SHORT_RULE,
} from './check-rules-checklist';
import {
  SCHEDULE_AFTER_EVENT_RULE,
  SCHEDULE_BAD_DATE_RULE,
  SCHEDULE_IN_PAST_RULE,
  SCHEDULE_NO_EVENT_DAY_RULE,
  SCHEDULE_TOO_SHORT_RULE,
  SCHEDULE_UNORDERED_RULE,
} from './check-rules-schedule';
import type { ChecklistItem, EventInput, Issue, ScheduleItem } from './types';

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
