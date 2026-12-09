/**
 * @module core/baseline
 * Deterministic fallback planner that produces a complete, rule-compliant
 * Mastermind breakdown and Workhorse deliverables without calling Gemini.
 */
import { BUDGET_SHARES, CORE_FORMAT, EVENT, MIN_CATERING_PER_GUEST } from '../config';
import { addDays, daysBetween } from './dates';
import { EVENT_TEMPLATES } from './event-templates-pro';
import { repairBudget } from './repair-budget';
import { formatInr } from './text-utils';
import type {
  Artifact,
  BudgetLine,
  ChecklistItem,
  EventInput,
  MastermindPlan,
  ScheduleItem,
  Workstream,
} from './types';

/**
 * Produces a short category note mentioning per-guest or percentage context.
 *
 * @param category - Budget line category name.
 * @param amount - Allocated integer rupee amount.
 * @param guests - Guest headcount.
 * @param share - Category fraction of total budget (`0..1`).
 * @returns Concise human-readable note for the budget table.
 */
function buildBudgetNote(category: string, amount: number, guests: number, share: number): string {
  const perGuest = Math.round(amount / Math.max(EVENT.minGuests, guests));
  const pct = String(Math.round(share * CORE_FORMAT.percentScale));
  if (category === EVENT.cateringCategory) {
    return `₹${formatInr(perGuest)} per guest`;
  }
  if (category === EVENT.contingencyCategory) {
    return `${pct}% reserve buffer`;
  }
  return `₹${formatInr(perGuest)} per guest (${pct}% share)`;
}

/**
 * Builds the deterministic Mastermind breakdown with real lead-time and per-guest figures.
 *
 * @param input - Validated event planning parameters.
 * @returns Three-task `MastermindPlan` covering schedule, budget and checklist.
 */
export function baselineMastermind(input: EventInput): MastermindPlan {
  const leadDays = Math.max(0, daysBetween(input.today, input.eventDate));
  const perGuest = Math.round(input.budget / Math.max(EVENT.minGuests, input.guests));
  const daysText = String(leadDays);
  const guestsText = String(input.guests);
  const perGuestText = `₹${formatInr(perGuest)}`;
  return {
    summary: `Plan a ${guestsText}-guest ${input.eventType} in ${daysText} days on ₹${formatInr(input.budget)} (${perGuestText} per guest).`,
    tasks: [
      {
        id: 'task-schedule',
        workstream: 'schedule',
        title: 'Build milestone timeline',
        instructions: `Sequence ${input.eventType} milestones across ${daysText} days (${input.today} to ${input.eventDate}) for ${guestsText} guests at ${perGuestText} per guest.`,
      },
      {
        id: 'task-budget',
        workstream: 'budget',
        title: 'Allocate rupee budget',
        instructions: `Split ₹${formatInr(input.budget)} (${perGuestText} per guest, ${daysText} days lead time) across ${input.eventType} categories with ≥5% contingency.`,
      },
      {
        id: 'task-checklist',
        workstream: 'checklist',
        title: 'Compile action checklist',
        instructions: `Create ${input.eventType} tasks over ${daysText} days for ${guestsText} guests (${perGuestText} per guest), all due by ${input.eventDate}.`,
      },
    ],
  };
}

/**
 * Builds deterministic schedule milestones scaled or compressed to the available lead time.
 *
 * @param input - Event planning parameters.
 * @returns Sorted `ScheduleItem` array within `[input.today, input.eventDate]`.
 */
export function baselineSchedule(input: EventInput): readonly ScheduleItem[] {
  const leadDays = Math.max(0, daysBetween(input.today, input.eventDate));
  const template = EVENT_TEMPLATES[input.eventType];
  if (leadDays < EVENT.shortNoticeDays) {
    return template.shortSteps.map((step, idx) => ({
      id: `sched-${String(idx + 1)}`,
      date: addDays(input.today, Math.round(leadDays * step.fraction)),
      title: step.title,
      phase: step.phase,
    }));
  }
  return template.fullSteps.map((step, idx) => ({
    id: `sched-${String(idx + 1)}`,
    date: addDays(input.today, step.offset(leadDays)),
    title: step.title,
    phase: step.phase,
  }));
}

/**
 * Builds deterministic integer-rupee budget lines whose sum equals `input.budget` exactly.
 *
 * @param input - Event planning parameters.
 * @returns Category allocations with the last line (`Contingency`) absorbing rounding.
 */
export function baselineBudget(input: EventInput): readonly BudgetLine[] {
  const entries = Object.entries(BUDGET_SHARES[input.eventType]);
  const safeGuests = Math.max(EVENT.minGuests, input.guests);
  let allocated = 0;
  const raw = entries.map(([category, share], idx) => {
    const isLast = idx === entries.length - 1;
    const amount = isLast ? input.budget - allocated : Math.round(input.budget * share);
    allocated += amount;
    return {
      category,
      amount,
      note: buildBudgetNote(category, amount, safeGuests, share),
    };
  });
  const catering = raw.find((l) => l.category === EVENT.cateringCategory)?.amount ?? 0;
  const minCatering = MIN_CATERING_PER_GUEST[input.eventType] * safeGuests;
  return catering >= minCatering ? raw : repairBudget({ ...input, guests: safeGuests }, raw);
}

/**
 * Builds 12 event-type-specific checklist items with monotonic due dates in `[today, eventDate]`.
 *
 * @param input - Event planning parameters.
 * @returns Ordered `ChecklistItem` array with valid due dates.
 */
export function baselineChecklist(input: EventInput): readonly ChecklistItem[] {
  const leadDays = Math.max(0, daysBetween(input.today, input.eventDate));
  const texts = EVENT_TEMPLATES[input.eventType].checklist;
  const count = texts.length;
  return texts.map((text, idx) => ({
    id: `check-${String(idx + 1)}`,
    text,
    dueDate: addDays(input.today, Math.round(leadDays * ((idx + 1) / count))),
  }));
}

/**
 * Builds a deterministic Workhorse deliverable (`schedule`, `budget` or `checklist`).
 *
 * @param input - Event planning parameters.
 * @param workstream - Target deliverable stream.
 * @returns Complete `Artifact` matching `workstream`.
 */
export function baselineArtifact(input: EventInput, workstream: Workstream): Artifact {
  if (workstream === 'schedule') {
    return { workstream: 'schedule', items: baselineSchedule(input) };
  }
  if (workstream === 'budget') {
    return { workstream: 'budget', lines: baselineBudget(input) };
  }
  return { workstream: 'checklist', items: baselineChecklist(input) };
}
