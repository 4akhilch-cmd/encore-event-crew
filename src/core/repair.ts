/**
 * @module core/repair
 * Deterministic last-resort repair engine. Guarantees an `Artifact` that never
 * throws and satisfies every error rule in `core/checks` (exact rupee sum,
 * floors on Catering and Contingency when affordable, clamped/sorted dates,
 * de-duplicated entries, and baseline top-ups).
 */
import { EVENT, MIN_CATERING_PER_GUEST } from '../config';
import { baselineBudget, baselineChecklist, baselineSchedule } from './baseline';
import { clampDate, isIsoDate } from './dates';
import type {
  Artifact,
  BudgetLine,
  ChecklistItem,
  EventInput,
  ScheduleItem,
  SchedulePhase,
} from './types';

const FALLBACK_TODAY = '2026-01-01';
const INR_FORMATTER = new Intl.NumberFormat('en-IN');
const RESERVED_BUDGET_SLOTS = 2;
const PHASE_RANK: Readonly<Record<SchedulePhase, number>> = {
  planning: 0,
  booking: 1,
  'final-week': 2,
  'event-day': 3,
};

interface WeightedSlot {
  readonly category: string;
  readonly floor: number;
  readonly weight: number;
  readonly note: string;
}

/** Normalises text keys for case-insensitive matching and de-duplication. */
function normaliseKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Sanitises `EventInput` fields so date/budget math never throws even on malformed inputs. */
function sanitiseInput(input: EventInput): EventInput {
  const today = isIsoDate(input.today) ? input.today : FALLBACK_TODAY;
  const eventDate =
    isIsoDate(input.eventDate) && input.eventDate >= today ? input.eventDate : today;
  const budget =
    Number.isFinite(input.budget) && input.budget >= 0 ? Math.round(input.budget) : EVENT.minBudget;
  const guests =
    Number.isFinite(input.guests) && input.guests >= 1 ? Math.round(input.guests) : EVENT.minGuests;
  return { ...input, today, eventDate, budget, guests };
}

/** Canonicalises Catering and Contingency names while preserving other trimmed labels. */
function canonicalCategory(trimmed: string): string {
  const key = normaliseKey(trimmed);
  if (key === normaliseKey(EVENT.cateringCategory)) return EVENT.cateringCategory;
  if (key === normaliseKey(EVENT.contingencyCategory)) return EVENT.contingencyCategory;
  return trimmed;
}

/** Drops negative/invalid budget lines and merges case-insensitive duplicate categories. */
function cleanAndMergeBudgetLines(lines: readonly BudgetLine[]): BudgetLine[] {
  const byKey = new Map<string, BudgetLine>();
  for (const line of lines) {
    const trimmed = line.category.trim();
    if (trimmed.length > 0 && Number.isFinite(line.amount) && line.amount >= 0) {
      const key = normaliseKey(trimmed);
      const existing = byKey.get(key);
      const prevNote = existing?.note ?? '';
      byKey.set(key, {
        category: existing ? existing.category : canonicalCategory(trimmed),
        amount: (existing ? existing.amount : 0) + line.amount,
        note: prevNote.length > 0 ? prevNote : line.note.trim(),
      });
    }
  }
  return [...byKey.values()];
}

/** Ensures a non-empty budget note for repaired or newly added lines. */
function ensureBudgetNote(category: string, note: string, amount: number, guests: number): string {
  if (note.length > 0) {
    return note;
  }
  if (category === EVENT.contingencyCategory) {
    return '5%+ contingency buffer';
  }
  const perGuest = INR_FORMATTER.format(Math.round(amount / guests));
  return `₹${perGuest} per guest`;
}

/** Distributes `surplus` integer rupees across weighted slots; last slot absorbs rounding. */
function allocateWeightedSlots(
  slots: readonly WeightedSlot[],
  surplus: number,
  guests: number,
): BudgetLine[] {
  const totalWeight = slots.reduce((acc, s) => acc + s.weight, 0);
  let distributed = 0;
  return slots.map((slot, idx) => {
    const isLast = idx === slots.length - 1;
    const weightedShare = totalWeight > 0 ? Math.floor((surplus * slot.weight) / totalWeight) : 0;
    const extra = isLast ? surplus - distributed : weightedShare;
    distributed += extra;
    const amount = slot.floor + extra;
    return {
      category: slot.category,
      amount,
      note: ensureBudgetNote(slot.category, slot.note, amount, guests),
    };
  });
}

/** Extracts Catering, other categories (capped) and Contingency from merged budget lines. */
function partitionBudgetLines(merged: readonly BudgetLine[]): {
  readonly catering: BudgetLine | undefined;
  readonly contingency: BudgetLine | undefined;
  readonly others: readonly BudgetLine[];
} {
  const catKey = normaliseKey(EVENT.cateringCategory);
  const contKey = normaliseKey(EVENT.contingencyCategory);
  const catering = merged.find((l) => normaliseKey(l.category) === catKey);
  const contingency = merged.find((l) => normaliseKey(l.category) === contKey);
  const others = merged
    .filter((l) => normaliseKey(l.category) !== catKey && normaliseKey(l.category) !== contKey)
    .slice(0, EVENT.maxBudgetLines - RESERVED_BUDGET_SLOTS);
  return { catering, contingency, others };
}

/** Repairs a budget split so sums are exact, negatives vanish and floors hold when affordable. */
function repairBudget(input: EventInput, lines: readonly BudgetLine[]): readonly BudgetLine[] {
  const cleaned = cleanAndMergeBudgetLines(lines);
  const merged = cleaned.length > 0 ? cleaned : baselineBudget(input);
  const { catering, contingency, others } = partitionBudgetLines(merged);

  const minCatering = MIN_CATERING_PER_GUEST[input.eventType] * input.guests;
  const minContingency = Math.ceil(input.budget * EVENT.minContingencyShare);
  const affordable = minCatering + minContingency <= input.budget;
  const catFloor = affordable ? minCatering : 0;
  const contFloor = Math.min(input.budget, minContingency);
  const surplus = input.budget - catFloor - contFloor;

  const fallbackOtherWeight = others.length > 0 && others.every((o) => o.amount === 0) ? 1 : 0;
  const catAmount = catering?.amount ?? 0;
  const contAmount = contingency?.amount ?? 0;
  const slots: WeightedSlot[] = [
    {
      category: EVENT.cateringCategory,
      floor: catFloor,
      weight: affordable ? Math.max(0, catAmount - catFloor) : Math.max(minCatering, catAmount),
      note: catering?.note ?? '',
    },
    ...others.map((o) => ({
      category: o.category,
      floor: 0,
      weight: o.amount > 0 ? o.amount : fallbackOtherWeight,
      note: o.note,
    })),
    {
      category: EVENT.contingencyCategory,
      floor: contFloor,
      weight: affordable ? Math.max(0, contAmount - contFloor) : 0,
      note: contingency?.note ?? '',
    },
  ];
  return allocateWeightedSlots(slots, surplus, input.guests);
}

/** Clamps and de-duplicates raw schedule items into valid `[today, eventDate]` dates. */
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

/** Sorts schedule milestones chronologically, caps length preserving event day, and assigns IDs. */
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

/** Clamps, de-duplicates, ensures event-day milestone, tops up from baseline and sorts. */
function repairSchedule(
  input: EventInput,
  items: readonly ScheduleItem[],
): readonly ScheduleItem[] {
  const seen = new Set<string>();
  const cleaned = cleanScheduleItems(input, items, seen);
  const baseItems = baselineSchedule(input);
  if (!cleaned.some((i) => i.date === input.eventDate)) {
    const baseEventTitle = baseItems[baseItems.length - 1]?.title ?? 'Event-day execution';
    const eventTitle = seen.has(normaliseKey(baseEventTitle))
      ? 'Event-day execution & closeout'
      : baseEventTitle;
    seen.add(normaliseKey(eventTitle));
    cleaned.push({ id: '', date: input.eventDate, title: eventTitle, phase: 'event-day' });
  }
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

/** Clamps due dates, removes case-insensitive duplicates and tops up checklist from baseline. */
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

/** Repairs any Workhorse `Artifact` so it passes every Devil's Advocate error rule without throwing. */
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
