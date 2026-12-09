/**
 * @module ui/fake-run
 * Local deterministic crew simulator used until AG-A's `orchestrator.ts` and
 * `transport.ts` land. Emits realistic `AgentEvent`s including one Devil's
 * Advocate budget rejection, revision, and approval.
 */
import { BUDGET_SHARES } from '../config';
import type {
  AgentEvent,
  BudgetLine,
  ChecklistItem,
  EventInput,
  FinalPlan,
  MastermindPlan,
  ScheduleItem,
} from '../core/types';
import { addDaysIso, daysBetweenIso, formatEventType, formatRupees } from './format';

const STEP_DELAY_MS = 140;
const BUDGET_OVERAGE_RUPEES = 42_000;
const PLANNING_FRACTION = 0.25;
const BOOKING_FRACTION = 0.55;
const FINAL_WEEK_DAYS = 7;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}

function buildBudgetLines(input: EventInput): BudgetLine[] {
  const shares = BUDGET_SHARES[input.eventType];
  const entries = Object.entries(shares);
  const lines: BudgetLine[] = [];
  let allocated = 0;
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (!entry) continue;
    const [category, share] = entry;
    const isLast = i === entries.length - 1;
    const amount = isLast ? input.budget - allocated : Math.round(input.budget * share);
    allocated += amount;
    lines.push({
      category,
      amount,
      note:
        category === 'Catering'
          ? `Estimated for ${String(input.guests)} guests`
          : `${String(Math.round(share * 100))}% target allocation`,
    });
  }
  return lines;
}

function clampDate(today: string, eventDate: string, offsetDays: number): string {
  const candidate = addDaysIso(today, Math.max(0, offsetDays));
  return candidate > eventDate ? eventDate : candidate;
}

function buildScheduleItems(input: EventInput): ScheduleItem[] {
  const span = Math.max(0, daysBetweenIso(input.today, input.eventDate));
  const d1 = clampDate(input.today, input.eventDate, Math.round(span * 0.05));
  const d2 = clampDate(input.today, input.eventDate, Math.round(span * PLANNING_FRACTION));
  const d3 = clampDate(input.today, input.eventDate, Math.round(span * BOOKING_FRACTION));
  const d4 = clampDate(input.today, input.eventDate, Math.max(0, span - FINAL_WEEK_DAYS));
  const d5 = clampDate(input.today, input.eventDate, Math.max(0, span - 2));
  return [
    { id: 'sch-1', date: d1, title: 'Lock guest list and event brief', phase: 'planning' },
    { id: 'sch-2', date: d2, title: 'Shortlist venues and catering menus', phase: 'planning' },
    { id: 'sch-3', date: d3, title: 'Sign venue, catering, and decor contracts', phase: 'booking' },
    {
      id: 'sch-4',
      date: d4,
      title: 'Confirm final headcount and vendor run-sheet',
      phase: 'final-week',
    },
    { id: 'sch-5', date: d5, title: 'Site walkthrough and AV sound check', phase: 'final-week' },
    {
      id: 'sch-6',
      date: input.eventDate,
      title: `${formatEventType(input.eventType)} day execution`,
      phase: 'event-day',
    },
  ];
}

function buildChecklistItems(input: EventInput): ChecklistItem[] {
  const span = Math.max(0, daysBetweenIso(input.today, input.eventDate));
  const at = (frac: number): string =>
    clampDate(input.today, input.eventDate, Math.round(span * frac));
  return [
    { id: 'chk-1', text: 'Finalise guest list and dietary preferences', dueDate: at(0.1) },
    { id: 'chk-2', text: 'Book primary venue and confirm rain backup', dueDate: at(0.2) },
    { id: 'chk-3', text: 'Taste-test and lock catering menu per guest', dueDate: at(0.35) },
    { id: 'chk-4', text: 'Confirm photography, music, and lighting vendors', dueDate: at(0.45) },
    { id: 'chk-5', text: 'Send invitations and track RSVPs', dueDate: at(0.55) },
    { id: 'chk-6', text: 'Approve seating plan and stage layout', dueDate: at(0.75) },
    { id: 'chk-7', text: 'Share vendor arrival schedule and contact sheet', dueDate: at(0.88) },
    {
      id: 'chk-8',
      text: 'Pack emergency kit, signage, and final vendor cheques',
      dueDate: at(0.95),
    },
  ];
}

function buildMastermindPlan(input: EventInput): MastermindPlan {
  const label = formatEventType(input.eventType).toLowerCase();
  return {
    summary: `Split the ${String(input.guests)}-guest ${label} (${formatRupees(input.budget)}) into three parallel deliverables.`,
    tasks: [
      {
        id: 'task-schedule',
        workstream: 'schedule',
        title: 'Build milestone schedule',
        instructions: `Create phase milestones between ${input.today} and ${input.eventDate}.`,
      },
      {
        id: 'task-budget',
        workstream: 'budget',
        title: 'Allocate rupee budget',
        instructions: `Split ${formatRupees(input.budget)} across categories with >= 5% contingency.`,
      },
      {
        id: 'task-checklist',
        workstream: 'checklist',
        title: 'Draft action checklist',
        instructions: `List actionable preparation tasks for ${String(input.guests)} guests.`,
      },
    ],
  };
}

function buildInitialFakeEvents(input: EventInput): AgentEvent[] {
  return [
    { agent: 'mastermind', kind: 'start', message: 'Reviewing event brief and constraints.' },
    {
      agent: 'mastermind',
      kind: 'plan',
      message: `Assigned 3 parallel workstreams for ${String(input.guests)} guests (${formatRupees(input.budget)}).`,
    },
    {
      agent: 'workhorse',
      kind: 'draft',
      workstream: 'schedule',
      round: 1,
      message: 'Drafted 6 schedule milestones across 4 phases.',
    },
    {
      agent: 'workhorse',
      kind: 'draft',
      workstream: 'budget',
      round: 1,
      message: 'Drafted category budget split.',
    },
    {
      agent: 'workhorse',
      kind: 'draft',
      workstream: 'checklist',
      round: 1,
      message: 'Drafted 8 dated checklist tasks.',
    },
  ];
}

function buildReviewFakeEvents(input: EventInput): AgentEvent[] {
  const overTotal = formatRupees(input.budget + BUDGET_OVERAGE_RUPEES);
  const overDiff = formatRupees(BUDGET_OVERAGE_RUPEES);
  const budgetCap = formatRupees(input.budget);
  return [
    {
      agent: 'devils-advocate',
      kind: 'approve',
      workstream: 'schedule',
      round: 1,
      message: 'Schedule dates fall within window and phases are in order.',
    },
    {
      agent: 'devils-advocate',
      kind: 'reject',
      workstream: 'budget',
      round: 1,
      message: `Sent back the budget: adds up to ${overTotal} — ${overDiff} over.`,
      issues: [
        {
          code: 'BUDGET_SUM_MISMATCH',
          severity: 'error',
          workstream: 'budget',
          message: `Category totals add up to ${overTotal}, which is ${overDiff} over the ${budgetCap} cap.`,
        },
      ],
    },
    {
      agent: 'devils-advocate',
      kind: 'approve',
      workstream: 'checklist',
      round: 1,
      message: 'Checklist covers venue, catering, invites, and day-of logistics.',
    },
  ];
}

function buildRevisionFakeEvents(input: EventInput): AgentEvent[] {
  const budgetCap = formatRupees(input.budget);
  return [
    {
      agent: 'workhorse',
      kind: 'revise',
      workstream: 'budget',
      round: 2,
      message: `Trimmed decor and venue lines to hit ${budgetCap} exactly.`,
    },
    {
      agent: 'devils-advocate',
      kind: 'approve',
      workstream: 'budget',
      round: 2,
      message: `Budget now sums to ${budgetCap} with healthy contingency.`,
    },
    { agent: 'mastermind', kind: 'done', message: 'All 3 workstreams approved. Plan ready.' },
  ];
}

function buildFakeEvents(input: EventInput): AgentEvent[] {
  return [
    ...buildInitialFakeEvents(input),
    ...buildReviewFakeEvents(input),
    ...buildRevisionFakeEvents(input),
  ];
}

/** Runs a realistic local simulation of `runCrew` with short pacing delays. */
export async function runFakeCrew(
  input: EventInput,
  onEvent: (event: AgentEvent) => void,
): Promise<FinalPlan> {
  const events = buildFakeEvents(input);
  for (const ev of events) {
    onEvent(ev);
    await wait(STEP_DELAY_MS);
  }
  return {
    input,
    mastermind: buildMastermindPlan(input),
    schedule: buildScheduleItems(input),
    budget: buildBudgetLines(input),
    checklist: buildChecklistItems(input),
    rounds: { schedule: 0, budget: 1, checklist: 0 },
    repaired: [],
    events,
    source: 'fallback',
  };
}
