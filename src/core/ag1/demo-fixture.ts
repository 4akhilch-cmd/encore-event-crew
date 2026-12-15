/**
 * @module core/ag1/demo-fixture
 * Recorded, realistic 3-agent argument fixture for the 12-second key-free demo.
 * Includes a CODE send-back on budget, an AI send-back on schedule (catering
 * booked too late), and a checklist revision so every workstream revises once
 * and the final assembled plan passes every deterministic rule.
 */
import { EXAMPLE_EXTRAS } from '../../config';
import { addDays } from '../dates';
import type {
  AgentTransport,
  Artifact,
  BudgetLine,
  ChecklistItem,
  EventInput,
  Issue,
  MastermindPlan,
  ScheduleItem,
} from '../types';

const DEMO_DAYS_AHEAD = 75;
const DEMO_BUDGET = 600_000;
const DEMO_GUESTS = 150;

/**
 * Builds the canonical demo `EventInput` matching the one-click example preset.
 * @param today Reference local ISO date (`YYYY-MM-DD`).
 * @returns Validated example `EventInput`.
 */
export function buildDemoInput(today: string): EventInput {
  return {
    eventType: 'wedding',
    eventDate: addDays(today, DEMO_DAYS_AHEAD),
    budget: DEMO_BUDGET,
    guests: DEMO_GUESTS,
    city: EXAMPLE_EXTRAS.city,
    venue: EXAMPLE_EXTRAS.venue,
    startTime: EXAMPLE_EXTRAS.startTime,
    notes:
      'Evening outdoor reception in Hyderabad with vegetarian catering, live acoustic music, and backup rain canopy.',
    today,
  };
}

/** Recorded Mastermind task breakdown for the demo wedding. */
export function getDemoMastermind(): MastermindPlan {
  return {
    summary:
      'Outdoor Hyderabad wedding for 150 guests (₹6,00,000): coordinate booking timeline, catering-first budget, and compliance checklist.',
    tasks: [
      {
        id: 'task-schedule',
        workstream: 'schedule',
        title: '75-day wedding milestone timeline',
        instructions: 'Lock venue, catering tasting, rain canopy, and event-day run sheet.',
      },
      {
        id: 'task-budget',
        workstream: 'budget',
        title: '₹6,00,000 Hyderabad wedding split',
        instructions: 'Allocate Catering >= ₹1,20,000, Contingency >= 5%, exact ₹6,00,000 sum.',
      },
      {
        id: 'task-checklist',
        workstream: 'checklist',
        title: 'Pre-event & vendor checklist',
        instructions: 'Include 10+ dated tasks covering FSSAI, sound cut-off, and rain backup.',
      },
    ],
  };
}

function demoSchedule(input: EventInput, revised: boolean): readonly ScheduleItem[] {
  const t = input.today;
  return [
    {
      id: 's1',
      date: addDays(t, 3),
      title: 'Shortlist & book Hyderabad garden venue',
      phase: 'planning',
    },
    {
      id: 's2',
      date: revised ? addDays(t, 14) : addDays(input.eventDate, -3),
      title: revised ? 'Catering tasting & lock (150 plates)' : 'Catering tasting & menu lock',
      phase: revised ? 'booking' : 'final-week',
    },
    { id: 's3', date: addDays(t, 28), title: 'Book acoustic band & rain canopy', phase: 'booking' },
    {
      id: 's4',
      date: addDays(t, 45),
      title: 'Send digital invites & dietary notes',
      phase: 'booking',
    },
    {
      id: 's5',
      date: addDays(input.eventDate, -5),
      title: 'Final walkthrough & 10 PM sound check',
      phase: 'final-week',
    },
    {
      id: 's6',
      date: input.eventDate,
      title: 'Wedding reception gates open at 18:00',
      phase: 'event-day',
    },
  ];
}

function demoBudget(revised: boolean): readonly BudgetLine[] {
  if (!revised) {
    // Deliberate CODE send-back: ₹6,60,000 total (over ₹6L cap) and missing Contingency
    return [
      { category: 'Venue', amount: 180_000, note: 'Hyderabad garden lawn' },
      { category: 'Catering', amount: 240_000, note: '150 guests @ ₹1,600/plate' },
      { category: 'Decor', amount: 140_000, note: 'Floral stage & canopy' },
      { category: 'Entertainment', amount: 100_000, note: 'Live acoustic trio' },
    ];
  }
  return [
    { category: 'Venue', amount: 150_000, note: 'Hyderabad garden lawn' },
    { category: 'Catering', amount: 225_000, note: '150 guests @ ₹1,500/plate' },
    { category: 'Decor', amount: 105_000, note: 'Stage, lights & rain canopy' },
    { category: 'Entertainment', amount: 72_000, note: 'Live acoustic trio' },
    { category: 'Contingency', amount: 48_000, note: '8% weather & guest reserve' },
  ];
}

function demoChecklist(input: EventInput, revised: boolean): readonly ChecklistItem[] {
  const t = input.today;
  const base: ChecklistItem[] = [
    {
      id: 'c1',
      text: 'Sign Hyderabad garden venue contract & rain-backup clause',
      dueDate: addDays(t, 5),
    },
    { id: 'c2', text: 'Verify caterer FSSAI registration & tasting menu', dueDate: addDays(t, 14) },
    { id: 'c3', text: 'Confirm 10:00 PM outdoor amplified sound cut-off', dueDate: addDays(t, 20) },
    { id: 'c4', text: 'Book waterproof canopy & generator backup', dueDate: addDays(t, 25) },
    { id: 'c5', text: 'Finalise acoustic band setlist & stage power', dueDate: addDays(t, 35) },
    { id: 'c6', text: 'Send invitations with RSVP & dietary form', dueDate: addDays(t, 40) },
    { id: 'c7', text: 'Lock guest count & seating chart', dueDate: addDays(t, 58) },
    { id: 'c8', text: 'Confirm valet parking marshals for 150 guests', dueDate: addDays(t, 64) },
  ];
  if (!revised) return base; // 8 items (< min 10) triggers CODE send-back
  return [
    ...base,
    { id: 'c9', text: 'Pack emergency kit, umbrellas & vendor contacts', dueDate: addDays(t, 70) },
    { id: 'c10', text: 'Run final venue & sound-check walkthrough', dueDate: addDays(t, 72) },
  ];
}

function waitMs(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function buildDemoWorkhorseArtifact(
  input: EventInput,
  workstream: Artifact['workstream'],
  revised: boolean,
): Artifact {
  if (workstream === 'schedule')
    return { workstream: 'schedule', items: demoSchedule(input, revised) };
  if (workstream === 'budget') return { workstream: 'budget', lines: demoBudget(revised) };
  return { workstream: 'checklist', items: demoChecklist(input, revised) };
}

/**
 * Creates a deterministic in-memory `AgentTransport` that replays the recorded
 * 3-agent argument with realistic pacing (~12 s total at default 1,200 ms/step).
 * @param stepDelayMs Delay per agent call in milliseconds (`0` for fast tests).
 * @returns Configured {@link AgentTransport}.
 */
export function createDemoTransport(stepDelayMs = 1_200): AgentTransport {
  const scheduleCriticCalls = { count: 0 };
  return {
    async mastermind() {
      await waitMs(stepDelayMs);
      return { source: 'ai', plan: getDemoMastermind() };
    },
    async workhorse(input, task, feedback) {
      await waitMs(stepDelayMs);
      return {
        source: 'ai',
        artifact: buildDemoWorkhorseArtifact(input, task.workstream, feedback.length > 0),
      };
    },
    async critic(_input, artifact: Artifact) {
      await waitMs(Math.round(stepDelayMs * 0.75));
      if (artifact.workstream === 'schedule') {
        scheduleCriticCalls.count += 1;
        if (scheduleCriticCalls.count === 1) {
          const issues: Issue[] = [
            {
              code: 'AI_BLOCKER',
              severity: 'error',
              workstream: 'schedule',
              message:
                'Catering tasting is 3 days before the wedding — move it at least 6 weeks earlier.',
            },
          ];
          return { source: 'ai', issues };
        }
      }
      return { source: 'ai', issues: [] };
    },
  };
}
