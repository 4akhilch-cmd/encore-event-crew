/**
 * @module core/checks
 * Deterministic Devil's Advocate rule engine. Every rule is a small exported
 * pure function returning a specific human-readable `Issue` (with `en-IN` ₹
 * formatting) or `null` when satisfied.
 */
import { BUDGET_SHARES, EVENT, MIN_CATERING_PER_GUEST } from '../config';
import { daysBetween, isIsoDate } from './dates';
import type { Artifact, BudgetLine, ChecklistItem, EventInput, Issue, ScheduleItem } from './types';

const INR_FORMATTER = new Intl.NumberFormat('en-IN');
const PERCENT_SCALE = 100;

/** Formats an integer rupee figure with `en-IN` lakh/crore separators. */
function formatInr(amount: number): string {
  return INR_FORMATTER.format(Math.round(amount));
}

/** Normalises free text for case-insensitive duplicate comparisons. */
function normaliseKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Collects non-null issues from a sequence of rule evaluations. */
function collectIssues(candidates: readonly (Issue | null)[]): Issue[] {
  const out: Issue[] = [];
  for (const issue of candidates) {
    if (issue !== null) {
      out.push(issue);
    }
  }
  return out;
}

/** Rejects an empty budget table (`BUDGET_EMPTY`). */
export function checkBudgetEmpty(lines: readonly BudgetLine[]): Issue | null {
  if (lines.length > 0) {
    return null;
  }
  return {
    code: 'BUDGET_EMPTY',
    severity: 'error',
    workstream: 'budget',
    message: 'Budget split has no categories — include Catering, Contingency and core event lines.',
  };
}

/** Rejects negative or non-finite budget amounts (`BUDGET_NEGATIVE`). */
export function checkBudgetNegative(lines: readonly BudgetLine[]): Issue | null {
  const offending = lines.find((line) => !Number.isFinite(line.amount) || line.amount < 0);
  if (!offending) {
    return null;
  }
  const amountText = Number.isFinite(offending.amount)
    ? `-₹${formatInr(Math.abs(offending.amount))}`
    : 'non-finite amount';
  return {
    code: 'BUDGET_NEGATIVE',
    severity: 'error',
    workstream: 'budget',
    message: `Budget line "${offending.category}" is negative (${amountText}) — every category must be ₹0 or more.`,
  };
}

/** Rejects a budget split whose sum differs from `input.budget` beyond tolerance (`BUDGET_SUM_MISMATCH`). */
export function checkBudgetSumMismatch(
  input: EventInput,
  lines: readonly BudgetLine[],
): Issue | null {
  if (lines.length === 0) {
    return null;
  }
  const sum = lines.reduce((acc, line) => acc + line.amount, 0);
  const diff = sum - input.budget;
  if (!Number.isFinite(diff) || Math.abs(diff) > EVENT.budgetToleranceRupees) {
    const direction = diff > 0 ? 'over' : 'under';
    const deltaText = Number.isFinite(diff) ? formatInr(Math.abs(diff)) : 'invalid';
    const sumText = Number.isFinite(sum) ? formatInr(sum) : 'invalid';
    return {
      code: 'BUDGET_SUM_MISMATCH',
      severity: 'error',
      workstream: 'budget',
      message: `Budget adds up to ₹${sumText} — ₹${deltaText} ${direction} your ₹${formatInr(input.budget)}.`,
    };
  }
  return null;
}

/** Rejects catering spend below `MIN_CATERING_PER_GUEST[eventType]` per guest (`CATERING_TOO_LOW`). */
export function checkCateringTooLow(input: EventInput, lines: readonly BudgetLine[]): Issue | null {
  if (lines.length === 0) {
    return null;
  }
  const targetKey = normaliseKey(EVENT.cateringCategory);
  const cateringTotal = lines
    .filter((line) => normaliseKey(line.category) === targetKey)
    .reduce((acc, line) => acc + line.amount, 0);
  const safeGuests = Math.max(1, input.guests);
  const perGuest = cateringTotal / safeGuests;
  const minimum = MIN_CATERING_PER_GUEST[input.eventType];
  if (perGuest >= minimum) {
    return null;
  }
  return {
    code: 'CATERING_TOO_LOW',
    severity: 'error',
    workstream: 'budget',
    message: `Catering allocates ₹${formatInr(Math.floor(perGuest))} per guest — a ${input.eventType} needs at least ₹${formatInr(minimum)} per guest (₹${formatInr(minimum * safeGuests)} total).`,
  };
}

/** Rejects budgets with less than 5 % contingency reserve (`NO_CONTINGENCY`). */
export function checkNoContingency(input: EventInput, lines: readonly BudgetLine[]): Issue | null {
  if (lines.length === 0) {
    return null;
  }
  const targetKey = normaliseKey(EVENT.contingencyCategory);
  const contingencyTotal = lines
    .filter((line) => normaliseKey(line.category) === targetKey)
    .reduce((acc, line) => acc + line.amount, 0);
  const minRequired = Math.ceil(input.budget * EVENT.minContingencyShare);
  if (contingencyTotal >= input.budget * EVENT.minContingencyShare) {
    return null;
  }
  const pct =
    input.budget > 0
      ? String(Math.floor((Math.max(0, contingencyTotal) / input.budget) * PERCENT_SCALE))
      : '0';
  return {
    code: 'NO_CONTINGENCY',
    severity: 'error',
    workstream: 'budget',
    message: `Contingency is ₹${formatInr(Math.max(0, contingencyTotal))} (${pct}%) — set aside at least 5% (₹${formatInr(minRequired)}) of ₹${formatInr(input.budget)}.`,
  };
}

/** Warns when two budget lines repeat the same category case-insensitively (`BUDGET_DUPLICATE_CATEGORY`). */
export function checkBudgetDuplicateCategory(lines: readonly BudgetLine[]): Issue | null {
  const seen = new Set<string>();
  for (const line of lines) {
    const key = normaliseKey(line.category);
    if (seen.has(key)) {
      return {
        code: 'BUDGET_DUPLICATE_CATEGORY',
        severity: 'warning',
        workstream: 'budget',
        message: `Duplicate budget category "${line.category.trim()}" — combine repeated categories into one line.`,
      };
    }
    seen.add(key);
  }
  return null;
}

/** Rejects schedules with fewer than `EVENT.minScheduleItems` milestones (`SCHEDULE_TOO_SHORT`). */
export function checkScheduleTooShort(items: readonly ScheduleItem[]): Issue | null {
  if (items.length >= EVENT.minScheduleItems) {
    return null;
  }
  return {
    code: 'SCHEDULE_TOO_SHORT',
    severity: 'error',
    workstream: 'schedule',
    message: `Schedule has only ${String(items.length)} milestone${items.length === 1 ? '' : 's'} — include at least ${String(EVENT.minScheduleItems)}.`,
  };
}

/** Rejects schedule items whose `date` is not a valid ISO calendar date (`SCHEDULE_BAD_DATE`). */
export function checkScheduleBadDate(items: readonly ScheduleItem[]): Issue | null {
  const bad = items.find((item) => !isIsoDate(item.date));
  if (!bad) {
    return null;
  }
  return {
    code: 'SCHEDULE_BAD_DATE',
    severity: 'error',
    workstream: 'schedule',
    message: `Milestone "${bad.title}" has an invalid date "${bad.date}" — dates must use YYYY-MM-DD.`,
  };
}

/** Rejects schedule milestones dated earlier than `input.today` (`SCHEDULE_IN_PAST`). */
export function checkScheduleInPast(
  input: EventInput,
  items: readonly ScheduleItem[],
): Issue | null {
  const past = items.find((item) => isIsoDate(item.date) && item.date < input.today);
  if (!past) {
    return null;
  }
  return {
    code: 'SCHEDULE_IN_PAST',
    severity: 'error',
    workstream: 'schedule',
    message: `Milestone "${past.title}" is dated ${past.date}, before today (${input.today}).`,
  };
}

/** Rejects schedule milestones dated after `input.eventDate` (`SCHEDULE_AFTER_EVENT`). */
export function checkScheduleAfterEvent(
  input: EventInput,
  items: readonly ScheduleItem[],
): Issue | null {
  const late = items.find((item) => isIsoDate(item.date) && item.date > input.eventDate);
  if (!late) {
    return null;
  }
  return {
    code: 'SCHEDULE_AFTER_EVENT',
    severity: 'error',
    workstream: 'schedule',
    message: `Milestone "${late.title}" is dated ${late.date}, after the event date (${input.eventDate}).`,
  };
}

/** Warns when schedule milestones are not sorted chronologically (`SCHEDULE_UNORDERED`). */
export function checkScheduleUnordered(items: readonly ScheduleItem[]): Issue | null {
  let previousDate = '';
  for (const item of items) {
    if (isIsoDate(item.date)) {
      if (previousDate !== '' && item.date < previousDate) {
        return {
          code: 'SCHEDULE_UNORDERED',
          severity: 'warning',
          workstream: 'schedule',
          message: `Schedule is out of chronological order — "${item.title}" (${item.date}) appears after ${previousDate}.`,
        };
      }
      previousDate = item.date;
    }
  }
  return null;
}

/** Rejects schedules missing an event-day milestone on `input.eventDate` (`SCHEDULE_NO_EVENT_DAY`). */
export function checkScheduleNoEventDay(
  input: EventInput,
  items: readonly ScheduleItem[],
): Issue | null {
  const hasEventDay = items.some((item) => isIsoDate(item.date) && item.date === input.eventDate);
  if (hasEventDay) {
    return null;
  }
  return {
    code: 'SCHEDULE_NO_EVENT_DAY',
    severity: 'error',
    workstream: 'schedule',
    message: `Schedule has no milestone on the event date (${input.eventDate}).`,
  };
}

/** Rejects checklists with fewer than `EVENT.minChecklistItems` tasks (`CHECKLIST_TOO_SHORT`). */
export function checkChecklistTooShort(items: readonly ChecklistItem[]): Issue | null {
  if (items.length >= EVENT.minChecklistItems) {
    return null;
  }
  return {
    code: 'CHECKLIST_TOO_SHORT',
    severity: 'error',
    workstream: 'checklist',
    message: `Checklist has only ${String(items.length)} item${items.length === 1 ? '' : 's'} — include at least ${String(EVENT.minChecklistItems)}.`,
  };
}

/** Rejects checklist items due before `input.today` or with malformed dates (`CHECKLIST_IN_PAST`). */
export function checkChecklistInPast(
  input: EventInput,
  items: readonly ChecklistItem[],
): Issue | null {
  const bad = items.find((item) => !isIsoDate(item.dueDate) || item.dueDate < input.today);
  if (!bad) {
    return null;
  }
  const detail = isIsoDate(bad.dueDate)
    ? `is due on ${bad.dueDate}, before today (${input.today})`
    : `has an invalid due date "${bad.dueDate}" (expected YYYY-MM-DD on or after ${input.today})`;
  return {
    code: 'CHECKLIST_IN_PAST',
    severity: 'error',
    workstream: 'checklist',
    message: `Checklist task "${bad.text}" ${detail}.`,
  };
}

/** Rejects checklist items due after `input.eventDate` (`CHECKLIST_DUE_AFTER_EVENT`). */
export function checkChecklistDueAfterEvent(
  input: EventInput,
  items: readonly ChecklistItem[],
): Issue | null {
  const late = items.find((item) => isIsoDate(item.dueDate) && item.dueDate > input.eventDate);
  if (!late) {
    return null;
  }
  return {
    code: 'CHECKLIST_DUE_AFTER_EVENT',
    severity: 'error',
    workstream: 'checklist',
    message: `Checklist task "${late.text}" is due on ${late.dueDate}, after the event date (${input.eventDate}).`,
  };
}

/** Warns when checklist items contain case-insensitive duplicate text (`CHECKLIST_DUPLICATE`). */
export function checkChecklistDuplicate(items: readonly ChecklistItem[]): Issue | null {
  const seen = new Set<string>();
  for (const item of items) {
    const key = normaliseKey(item.text);
    if (seen.has(key)) {
      return {
        code: 'CHECKLIST_DUPLICATE',
        severity: 'warning',
        workstream: 'checklist',
        message: `Duplicate checklist task "${item.text.trim()}" — remove repeated items.`,
      };
    }
    seen.add(key);
  }
  return null;
}

/** Warns when the event is fewer than `EVENT.shortNoticeDays` away (`SHORT_NOTICE`). */
export function checkShortNotice(input: EventInput): Issue | null {
  if (!isIsoDate(input.today) || !isIsoDate(input.eventDate)) {
    return null;
  }
  const days = daysBetween(input.today, input.eventDate);
  if (days >= EVENT.shortNoticeDays) {
    return null;
  }
  const clamped = Math.max(0, days);
  return {
    code: 'SHORT_NOTICE',
    severity: 'warning',
    workstream: 'schedule',
    message: `Short notice: only ${String(clamped)} day${clamped === 1 ? '' : 's'} until your ${input.eventType} (under ${String(EVENT.shortNoticeDays)} days).`,
  };
}

/** Warns when total budget per guest cannot comfortably support baseline catering (`LOW_BUDGET_PER_GUEST`). */
export function checkLowBudgetPerGuest(input: EventInput): Issue | null {
  const safeGuests = Math.max(1, input.guests);
  const perGuest = input.budget / safeGuests;
  const minCatering = MIN_CATERING_PER_GUEST[input.eventType];
  const cateringShare = BUDGET_SHARES[input.eventType].Catering;
  const recommendedPerGuest = Math.ceil(minCatering / cateringShare);
  if (perGuest >= recommendedPerGuest) {
    return null;
  }
  return {
    code: 'LOW_BUDGET_PER_GUEST',
    severity: 'warning',
    workstream: 'budget',
    message: `Budget averages ₹${formatInr(Math.floor(perGuest))} per guest — tight for a ${input.eventType} (recommend ≥₹${formatInr(recommendedPerGuest)} per guest so catering meets ₹${formatInr(minCatering)}/guest).`,
  };
}

/** Runs all Devil's Advocate rules applicable to a single deliverable `artifact`. */
export function checkArtifact(input: EventInput, artifact: Artifact): Issue[] {
  if (artifact.workstream === 'budget') {
    return collectIssues([
      checkBudgetEmpty(artifact.lines),
      checkBudgetNegative(artifact.lines),
      checkBudgetSumMismatch(input, artifact.lines),
      checkCateringTooLow(input, artifact.lines),
      checkNoContingency(input, artifact.lines),
      checkBudgetDuplicateCategory(artifact.lines),
    ]);
  }
  if (artifact.workstream === 'schedule') {
    return collectIssues([
      checkScheduleTooShort(artifact.items),
      checkScheduleBadDate(artifact.items),
      checkScheduleInPast(input, artifact.items),
      checkScheduleAfterEvent(input, artifact.items),
      checkScheduleUnordered(artifact.items),
      checkScheduleNoEventDay(input, artifact.items),
    ]);
  }
  return collectIssues([
    checkChecklistTooShort(artifact.items),
    checkChecklistInPast(input, artifact.items),
    checkChecklistDueAfterEvent(input, artifact.items),
    checkChecklistDuplicate(artifact.items),
  ]);
}

/** Runs input-level feasibility warnings (`SHORT_NOTICE`, `LOW_BUDGET_PER_GUEST`). */
export function checkInput(input: EventInput): Issue[] {
  return collectIssues([checkShortNotice(input), checkLowBudgetPerGuest(input)]);
}

/** True when at least one issue has `severity === 'error'` (requiring a send-back or repair). */
export function hasErrors(issues: readonly Issue[]): boolean {
  return issues.some((issue) => issue.severity === 'error');
}
