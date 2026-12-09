/**
 * @module core/repair
 * Deterministic last-resort repair engine. Guarantees an `Artifact` that never
 * throws and satisfies every error rule in `core/checks` (exact rupee sum,
 * floors on Catering and Contingency when affordable, clamped/sorted dates,
 * de-duplicated entries, and baseline top-ups).
 */
import { CORE_TIME, EVENT } from '../config';
import { baselineChecklist } from './baseline';
import { clampDate, isIsoDate } from './dates';
import { repairBudget } from './repair-budget';
import { repairSchedule } from './repair-schedule';
import { normaliseKey } from './text-utils';
import type { Artifact, ChecklistItem, EventInput } from './types';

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
