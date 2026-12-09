/**
 * @module core/check-rules-timeline
 * Declarative rule-table entries (`{ code, severity, workstream, test }`) for
 * the `schedule` and `checklist` workstreams.
 */
import { EVENT } from '../config';
import { defineRule, type RuleSpec } from './check-rules-budget';
import { isIsoDate } from './dates';
import { normaliseKey } from './text-utils';
import type { ChecklistItem, EventInput, ScheduleItem } from './types';

/** Checks that a schedule contains at least `EVENT.minScheduleItems` milestones. */
function testScheduleTooShort(_input: EventInput, items: readonly ScheduleItem[]): string | null {
  return items.length >= EVENT.minScheduleItems
    ? null
    : `Schedule has only ${String(items.length)} milestone${items.length === 1 ? '' : 's'} — include at least ${String(EVENT.minScheduleItems)}.`;
}

/** Checks that every schedule milestone has a valid ISO `YYYY-MM-DD` date. */
function testScheduleBadDate(_input: EventInput, items: readonly ScheduleItem[]): string | null {
  const bad = items.find((item) => !isIsoDate(item.date));
  return bad
    ? `Milestone "${bad.title}" has an invalid date "${bad.date}" — dates must use YYYY-MM-DD.`
    : null;
}

/** Checks that no schedule milestone precedes `input.today`. */
function testScheduleInPast(input: EventInput, items: readonly ScheduleItem[]): string | null {
  const past = items.find((item) => isIsoDate(item.date) && item.date < input.today);
  return past
    ? `Milestone "${past.title}" is dated ${past.date}, before today (${input.today}).`
    : null;
}

/** Checks that no schedule milestone follows `input.eventDate`. */
function testScheduleAfterEvent(input: EventInput, items: readonly ScheduleItem[]): string | null {
  const late = items.find((item) => isIsoDate(item.date) && item.date > input.eventDate);
  return late
    ? `Milestone "${late.title}" is dated ${late.date}, after the event date (${input.eventDate}).`
    : null;
}

/** Checks that valid-date schedule milestones appear in non-decreasing date order. */
function testScheduleUnordered(_input: EventInput, items: readonly ScheduleItem[]): string | null {
  let previousDate = '';
  for (const item of items) {
    if (isIsoDate(item.date)) {
      if (previousDate !== '' && item.date < previousDate) {
        return `Schedule is out of chronological order — "${item.title}" (${item.date}) appears after ${previousDate}.`;
      }
      previousDate = item.date;
    }
  }
  return null;
}

/** Checks that at least one schedule milestone falls on `input.eventDate`. */
function testScheduleNoEventDay(input: EventInput, items: readonly ScheduleItem[]): string | null {
  const hasEventDay = items.some((item) => isIsoDate(item.date) && item.date === input.eventDate);
  return hasEventDay ? null : `Schedule has no milestone on the event date (${input.eventDate}).`;
}

/** Checks that a checklist contains at least `EVENT.minChecklistItems` tasks. */
function testChecklistTooShort(_input: EventInput, items: readonly ChecklistItem[]): string | null {
  return items.length >= EVENT.minChecklistItems
    ? null
    : `Checklist has only ${String(items.length)} item${items.length === 1 ? '' : 's'} — include at least ${String(EVENT.minChecklistItems)}.`;
}

/** Checks that every checklist due date is valid ISO and on or after `input.today`. */
function testChecklistInPast(input: EventInput, items: readonly ChecklistItem[]): string | null {
  const bad = items.find((item) => !isIsoDate(item.dueDate) || item.dueDate < input.today);
  if (!bad) return null;
  const detail = isIsoDate(bad.dueDate)
    ? `is due on ${bad.dueDate}, before today (${input.today})`
    : `has an invalid due date "${bad.dueDate}" (expected YYYY-MM-DD on or after ${input.today})`;
  return `Checklist task "${bad.text}" ${detail}.`;
}

/** Checks that no checklist due date exceeds `input.eventDate`. */
function testChecklistDueAfter(input: EventInput, items: readonly ChecklistItem[]): string | null {
  const late = items.find((item) => isIsoDate(item.dueDate) && item.dueDate > input.eventDate);
  return late
    ? `Checklist task "${late.text}" is due on ${late.dueDate}, after the event date (${input.eventDate}).`
    : null;
}

/** Checks for case-insensitive duplicate checklist task descriptions. */
function testChecklistDuplicate(
  _input: EventInput,
  items: readonly ChecklistItem[],
): string | null {
  const seen = new Set<string>();
  for (const item of items) {
    const key = normaliseKey(item.text);
    if (seen.has(key)) {
      return `Duplicate checklist task "${item.text.trim()}" — remove repeated items.`;
    }
    seen.add(key);
  }
  return null;
}

/** Rule `SCHEDULE_TOO_SHORT`: schedule must contain at least `EVENT.minScheduleItems` milestones. */
export const SCHEDULE_TOO_SHORT_RULE = defineRule(
  'SCHEDULE_TOO_SHORT',
  'error',
  'schedule',
  testScheduleTooShort,
);

/** Rule `SCHEDULE_BAD_DATE`: every schedule milestone must carry a valid ISO `YYYY-MM-DD` date. */
export const SCHEDULE_BAD_DATE_RULE = defineRule(
  'SCHEDULE_BAD_DATE',
  'error',
  'schedule',
  testScheduleBadDate,
);

/** Rule `SCHEDULE_IN_PAST`: no schedule milestone may be dated before `input.today`. */
export const SCHEDULE_IN_PAST_RULE = defineRule(
  'SCHEDULE_IN_PAST',
  'error',
  'schedule',
  testScheduleInPast,
);

/** Rule `SCHEDULE_AFTER_EVENT`: no schedule milestone may be dated after `input.eventDate`. */
export const SCHEDULE_AFTER_EVENT_RULE = defineRule(
  'SCHEDULE_AFTER_EVENT',
  'error',
  'schedule',
  testScheduleAfterEvent,
);

/** Rule `SCHEDULE_UNORDERED`: warns when valid-date milestones appear out of chronological order. */
export const SCHEDULE_UNORDERED_RULE = defineRule(
  'SCHEDULE_UNORDERED',
  'warning',
  'schedule',
  testScheduleUnordered,
);

/** Rule `SCHEDULE_NO_EVENT_DAY`: at least one milestone must fall on `input.eventDate`. */
export const SCHEDULE_NO_EVENT_DAY_RULE = defineRule(
  'SCHEDULE_NO_EVENT_DAY',
  'error',
  'schedule',
  testScheduleNoEventDay,
);

/** Ordered declarative rule table for the `schedule` workstream. */
export const SCHEDULE_RULES: readonly RuleSpec<readonly ScheduleItem[]>[] = [
  SCHEDULE_TOO_SHORT_RULE,
  SCHEDULE_BAD_DATE_RULE,
  SCHEDULE_IN_PAST_RULE,
  SCHEDULE_AFTER_EVENT_RULE,
  SCHEDULE_UNORDERED_RULE,
  SCHEDULE_NO_EVENT_DAY_RULE,
];

/** Rule `CHECKLIST_TOO_SHORT`: checklist must contain at least `EVENT.minChecklistItems` tasks. */
export const CHECKLIST_TOO_SHORT_RULE = defineRule(
  'CHECKLIST_TOO_SHORT',
  'error',
  'checklist',
  testChecklistTooShort,
);

/** Rule `CHECKLIST_IN_PAST`: due dates must be valid ISO dates on or after `input.today`. */
export const CHECKLIST_IN_PAST_RULE = defineRule(
  'CHECKLIST_IN_PAST',
  'error',
  'checklist',
  testChecklistInPast,
);

/** Rule `CHECKLIST_DUE_AFTER_EVENT`: due dates must not exceed `input.eventDate`. */
export const CHECKLIST_DUE_AFTER_EVENT_RULE = defineRule(
  'CHECKLIST_DUE_AFTER_EVENT',
  'error',
  'checklist',
  testChecklistDueAfter,
);

/** Rule `CHECKLIST_DUPLICATE`: warns on case-insensitive duplicate checklist task descriptions. */
export const CHECKLIST_DUPLICATE_RULE = defineRule(
  'CHECKLIST_DUPLICATE',
  'warning',
  'checklist',
  testChecklistDuplicate,
);

/** Ordered declarative rule table for the `checklist` workstream. */
export const CHECKLIST_RULES: readonly RuleSpec<readonly ChecklistItem[]>[] = [
  CHECKLIST_TOO_SHORT_RULE,
  CHECKLIST_IN_PAST_RULE,
  CHECKLIST_DUE_AFTER_EVENT_RULE,
  CHECKLIST_DUPLICATE_RULE,
];
