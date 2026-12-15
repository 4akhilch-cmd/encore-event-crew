/**
 * @module core/types
 * Shared contract between the agent orchestrator, the API and the UI.
 * Every module imports its domain types from here, so the three agents,
 * the rules engine and the screens always agree on one shape.
 */

/** Kinds of event the planner supports. */
export type EventType =
  'wedding' | 'birthday' | 'conference' | 'corporate' | 'party' | 'meetup' | 'other';

/** Whether the event venue is indoor or outdoor. */
export type VenueType = 'indoor' | 'outdoor';

/** The four required user inputs (+ optional details and the client's date). */
export interface EventInput {
  readonly eventType: EventType;
  /** Event date, ISO `YYYY-MM-DD`. */
  readonly eventDate: string;
  /** Total budget in whole rupees. */
  readonly budget: number;
  readonly guests: number;
  readonly notes?: string;
  /** Optional city name (letters and spaces, max 60 chars). */
  readonly city?: string;
  /** Optional indoor/outdoor venue preference. */
  readonly venue?: VenueType;
  /** Optional 24-hour start time (`HH:MM`). */
  readonly startTime?: string;
  /** "Today" as `YYYY-MM-DD` (client local date, clamped on the server). */
  readonly today: string;
}

/** The three deliverables the Mastermind assigns. */
export type Workstream = 'schedule' | 'budget' | 'checklist';

/** One task the Mastermind assigns to the Workhorse. */
export interface MastermindTask {
  readonly id: string;
  readonly workstream: Workstream;
  readonly title: string;
  readonly instructions: string;
}

/** Mastermind output: a short summary plus exactly one task per workstream. */
export interface MastermindPlan {
  readonly summary: string;
  readonly tasks: readonly MastermindTask[];
}

/** Schedule phases, in time order. */
export type SchedulePhase = 'planning' | 'booking' | 'final-week' | 'event-day';

/** One dated milestone in the schedule. */
export interface ScheduleItem {
  readonly id: string;
  /** ISO `YYYY-MM-DD`. */
  readonly date: string;
  readonly title: string;
  readonly phase: SchedulePhase;
}

/** One line of the budget split, in whole rupees. */
export interface BudgetLine {
  readonly category: string;
  readonly amount: number;
  readonly note: string;
}

/** One checklist item with a due date. */
export interface ChecklistItem {
  readonly id: string;
  readonly text: string;
  /** ISO `YYYY-MM-DD`. */
  readonly dueDate: string;
}

/** A Workhorse deliverable for one workstream. */
export type Artifact =
  | { readonly workstream: 'schedule'; readonly items: readonly ScheduleItem[] }
  | { readonly workstream: 'budget'; readonly lines: readonly BudgetLine[] }
  | { readonly workstream: 'checklist'; readonly items: readonly ChecklistItem[] };

/** A problem the Devil's Advocate found. Only `error` forces a send-back. */
export interface Issue {
  readonly code: string;
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly workstream: Workstream;
}

/** Whether a result came from Gemini or deterministic logic. */
export type Source = 'ai' | 'fallback';

/** Agent identifiers used in the UI and the log. */
export type AgentName = 'mastermind' | 'workhorse' | 'devils-advocate';

/** What happened in one step of the crew run. */
export type AgentEventKind =
  'start' | 'plan' | 'draft' | 'reject' | 'approve' | 'revise' | 'repair' | 'fallback' | 'done';

/** One entry in the Agent room log. */
export interface AgentEvent {
  readonly agent: AgentName;
  readonly kind: AgentEventKind;
  readonly message: string;
  readonly workstream?: Workstream;
  readonly round?: number;
  readonly issues?: readonly Issue[];
}

/** Everything the UI needs to show the finished plan. */
export interface FinalPlan {
  readonly input: EventInput;
  readonly mastermind: MastermindPlan;
  readonly schedule: readonly ScheduleItem[];
  readonly budget: readonly BudgetLine[];
  readonly checklist: readonly ChecklistItem[];
  /** Revision rounds used per workstream (0 = approved first time). */
  readonly rounds: Readonly<Record<Workstream, number>>;
  /** Workstreams the rules engine had to repair after the last round. */
  readonly repaired: readonly Workstream[];
  readonly events: readonly AgentEvent[];
  readonly source: Source | 'mixed';
}

/** How the orchestrator reaches the agents (HTTP in the app, mocks in tests). */
export interface AgentTransport {
  mastermind(input: EventInput): Promise<{ source: Source; plan: MastermindPlan }>;
  workhorse(
    input: EventInput,
    task: MastermindTask,
    feedback: readonly Issue[],
    previous?: Artifact,
  ): Promise<{ source: Source; artifact: Artifact }>;
  critic(
    input: EventInput,
    artifact: Artifact,
  ): Promise<{ source: Source; issues: readonly Issue[] }>;
}
