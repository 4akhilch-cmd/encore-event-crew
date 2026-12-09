/**
 * @module core/check-rules-checklist
 * Declarative rule-table entries (`{ code, severity, workstream, test }`) for
 * the `checklist` workstream.
 */
import { EVENT } from '../config';
import { defineRule, type RuleSpec } from './check-rule-engine';
import { isIsoDate } from './dates';
import { normaliseKey } from './text-utils';
import type { ChecklistItem, EventInput } from './types';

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
