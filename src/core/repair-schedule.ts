/**
 * @module core/repair-schedule
 * Deterministic schedule repair helpers: clamps dates into `[today, eventDate]`,
 * de-duplicates milestones, guarantees an event-day entry, tops up from baseline,
 * and sorts chronologically.
 */
import { EVENT } from '../config';
import { baselineSchedule } from './baseline';
import { clampDate, isIsoDate } from './dates';
import { normaliseKey } from './text-utils';
import type { EventInput, ScheduleItem, SchedulePhase } from './types';

const PHASE_RANK: Readonly<Record<SchedulePhase, number>> = {
  planning: 0,
  booking: 1,
  'final-week': 2,
  'event-day': 3,
};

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
 * Clamps, de-duplicates, ensures an event-day milestone, tops up from baseline and sorts.
 *
 * @param input - Sanitised event planning parameters.
 * @param items - Draft schedule milestones.
 * @returns Rule-compliant `ScheduleItem` list.
 */
export function repairSchedule(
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
