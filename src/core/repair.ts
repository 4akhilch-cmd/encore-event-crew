/**
 * @module core/repair
 * Deterministic last-resort repair engine. Guarantees an `Artifact` that never
 * throws and satisfies every error rule in `core/checks` (exact rupee sum,
 * floors on Catering and Contingency when affordable, clamped/sorted dates,
 * de-duplicated entries, and baseline top-ups).
 */
import { CORE_TIME, EVENT } from '../config';
import { baselineChecklist, baselineSchedule } from './baseline';
import { clampDate, isIsoDate } from './dates';
import { repairBudget } from './repair-budget';
import { normaliseKey } from './text-utils';
import type { Artifact, ChecklistItem, EventInput, ScheduleItem, SchedulePhase } from './types';

const PHASE_RANK: Readonly<Record<SchedulePhase, number>> = {
  planning: 0,
  booking: 1,
  'final-week': 2,
  'event-day': 3,
};

/**
 * Sanitises `EventInput` fields so date and budget math never throws on malformed inputs.
 *
 * @param input - Raw event planning parameters.
 * @returns Defensive `EventInput` with valid ISO dates and finite integer counts.
 */
function sanitiseInput(input: EventInput): EventInput {
  const today = isIsoDate(input.today) ? input.today : CORE_TIME.fallbackToday;
  const eventDate =
    isIsoDate(input.eventDate) && input.eventDate >= today ? input.eventDate : today;
  const budget =
    Number.isFinite(input.budget) && input.budget >= 0 ? Math.round(input.budget) : EVENT.minBudget;
  const guests =
    Number.isFinite(input.guests) && input.guests >= EVENT.minGuests
      ? Math.round(input.guests)
      : EVENT.minGuests;
  return { ...input, today, eventDate, budget, guests };
}

/**
 * Clamps and de-duplicates raw schedule items into valid `[today, eventDate]` dates.
 *
 * @param input - Sanitised event planning parameters.
 * @param items - Draft schedule milestones.
 * @param seen - Mutable set tracking normalised milestone titles.
 * @returns Cleaned, unique-title schedule milestones.
 */
function cleanScheduleItems(
  input: EventInput,
  items: readonly ScheduleItem[],
  seen: Set<string>,
): ScheduleItem[] {
  const cleaned: ScheduleItem[] = [];
  for (const item of items) {
    const title = item.title.trim() || 'Event milestone';
    const key = normaliseKey(title);
    if (!seen.has(key)) {
      seen.add(key);
      const fallbackDate = item.phase === 'event-day' ? input.eventDate : input.today;
      const date = isIsoDate(item.date)
        ? clampDate(item.date, input.today, input.eventDate)
        : fallbackDate;
      cleaned.push({ id: item.id.trim(), date, title, phase: item.phase });
    }
  }
  return cleaned;
}

/**
 * Appends an event-day milestone on `input.eventDate` when none is present.
 *
 * @param input - Sanitised event planning parameters.
 * @param cleaned - Mutable cleaned schedule items.
 * @param baseItems - Baseline schedule items for the event type.
 * @param seen - Set of already-used normalised titles.
 */
function ensureEventDayItem(
  input: EventInput,
  cleaned: ScheduleItem[],
  baseItems: readonly ScheduleItem[],
  seen: Set<string>,
): void {
  if (cleaned.some((i) => i.date === input.eventDate)) {
    return;
  }
  const baseEventTitle = baseItems[baseItems.length - 1]?.title ?? 'Event-day execution';
  const eventTitle = seen.has(normaliseKey(baseEventTitle))
    ? 'Event-day execution & closeout'
    : baseEventTitle;
  seen.add(normaliseKey(eventTitle));
  cleaned.push({ id: '', date: input.eventDate, title: eventTitle, phase: 'event-day' });
}

/**
 * Sorts schedule milestones chronologically, caps length preserving event day, and assigns IDs.
 *
 * @param items - Unsorted schedule milestones containing an event-day item.
 * @returns Chronologically ordered, bounded schedule items with non-empty IDs.
 */
function finaliseScheduleOrder(items: readonly ScheduleItem[]): readonly ScheduleItem[] {
  const sorted = [...items].sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    return byDate !== 0 ? byDate : PHASE_RANK[a.phase] - PHASE_RANK[b.phase];
  });
  const lastItem = sorted[sorted.length - 1];
  const capped =
    sorted.length > EVENT.maxScheduleItems && lastItem
      ? [...sorted.slice(0, EVENT.maxScheduleItems - 1), lastItem]
      : sorted;
  return capped.map((item, idx) => ({
    ...item,
    id: item.id.length > 0 ? item.id : `sched-${String(idx + 1)}`,
  }));
}

/**
 * Clamps, de-duplicates, ensures event-day milestone, tops up from baseline and sorts.
 *
 * @param input - Sanitised event planning parameters.
 * @param items - Draft schedule milestones.
 * @returns Rule-compliant `ScheduleItem` list.
 */
function repairSchedule(
  input: EventInput,
  items: readonly ScheduleItem[],
): readonly ScheduleItem[] {
  const seen = new Set<string>();
  const cleaned = cleanScheduleItems(input, items, seen);
  const baseItems = baselineSchedule(input);
  ensureEventDayItem(input, cleaned, baseItems, seen);
  for (const candidate of baseItems) {
    if (cleaned.length >= EVENT.minScheduleItems) break;
    const key = normaliseKey(candidate.title);
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push({
        id: candidate.id,
        date: clampDate(candidate.date, input.today, input.eventDate),
        title: candidate.title,
        phase: candidate.phase,
      });
    }
  }
  return finaliseScheduleOrder(cleaned);
}

/**
 * Clamps due dates, removes case-insensitive duplicates and tops up checklist from baseline.
 *
 * @param input - Sanitised event planning parameters.
 * @param items - Draft checklist items.
 * @returns Rule-compliant `ChecklistItem` list.
 */
function repairChecklist(
  input: EventInput,
  items: readonly ChecklistItem[],
): readonly ChecklistItem[] {
  const seen = new Set<string>();
  const cleaned: ChecklistItem[] = [];
  for (const item of items) {
    const text = item.text.trim();
    const key = normaliseKey(text);
    if (text.length > 0 && !seen.has(key)) {
      seen.add(key);
      const dueDate = isIsoDate(item.dueDate)
        ? clampDate(item.dueDate, input.today, input.eventDate)
        : input.eventDate;
      cleaned.push({ id: item.id.trim(), text, dueDate });
    }
  }
  for (const candidate of baselineChecklist(input)) {
    if (cleaned.length >= EVENT.minChecklistItems) break;
    const key = normaliseKey(candidate.text);
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push({
        id: candidate.id,
        text: candidate.text,
        dueDate: clampDate(candidate.dueDate, input.today, input.eventDate),
      });
    }
  }
  return cleaned.slice(0, EVENT.maxChecklistItems).map((item, idx) => ({
    ...item,
    id: item.id.length > 0 ? item.id : `check-${String(idx + 1)}`,
  }));
}

/**
 * Repairs any Workhorse `Artifact` so it passes every Devil's Advocate error rule without throwing.
 *
 * @param input - Event planning parameters.
 * @param artifact - Draft schedule, budget or checklist deliverable.
 * @returns Repaired `Artifact` guaranteed to pass all deterministic error rules.
 */
export function repairArtifact(input: EventInput, artifact: Artifact): Artifact {
  const safeInput = sanitiseInput(input);
  if (artifact.workstream === 'budget') {
    return { workstream: 'budget', lines: repairBudget(safeInput, artifact.lines) };
  }
  if (artifact.workstream === 'schedule') {
    return { workstream: 'schedule', items: repairSchedule(safeInput, artifact.items) };
  }
  return { workstream: 'checklist', items: repairChecklist(safeInput, artifact.items) };
}
