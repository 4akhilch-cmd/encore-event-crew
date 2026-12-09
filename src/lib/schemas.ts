/**
 * @module lib/schemas
 * Shared API request schemas and response types. Model-output Zod schemas live
 * in {@link module:lib/model-schemas} and Gemini `Schema` objects in
 * {@link module:lib/gemini-schemas}; both are re-exported here.
 */
import { z } from 'zod';
import { EVENT } from '../config';
import type { Artifact, Issue, MastermindPlan } from '../core/types';
import {
  CRITIC_GEMINI_SCHEMA,
  MASTERMIND_GEMINI_SCHEMA,
  WORKHORSE_BUDGET_GEMINI_SCHEMA,
  WORKHORSE_CHECKLIST_GEMINI_SCHEMA,
  WORKHORSE_SCHEDULE_GEMINI_SCHEMA,
} from './gemini-schemas';
import {
  CriticModelOutputSchema,
  IsoDateSchema,
  MastermindModelOutputSchema,
  parseIsoParts,
  SchedulePhaseSchema,
  WorkhorseBudgetModelOutputSchema,
  WorkhorseChecklistModelOutputSchema,
  WorkhorseScheduleModelOutputSchema,
  WorkstreamSchema,
  type CriticModelOutput,
  type MastermindModelOutput,
} from './model-schemas';

export {
  CRITIC_GEMINI_SCHEMA,
  CriticModelOutputSchema,
  IsoDateSchema,
  MASTERMIND_GEMINI_SCHEMA,
  MastermindModelOutputSchema,
  SchedulePhaseSchema,
  WORKHORSE_BUDGET_GEMINI_SCHEMA,
  WORKHORSE_CHECKLIST_GEMINI_SCHEMA,
  WORKHORSE_SCHEDULE_GEMINI_SCHEMA,
  WorkhorseBudgetModelOutputSchema,
  WorkhorseChecklistModelOutputSchema,
  WorkhorseScheduleModelOutputSchema,
  WorkstreamSchema,
  type CriticModelOutput,
  type MastermindModelOutput,
};

const ISO_DATE_CHARS = 10;
const MAX_FEEDBACK_ISSUES = 20;

/** Returns the ISO date `years` calendar years after `iso`. */
function addYearsIso(iso: string, years: number): string {
  const [y, m, d] = parseIsoParts(iso);
  return new Date(Date.UTC(y + years, m - 1, d)).toISOString().slice(0, ISO_DATE_CHARS);
}

/** Whether a response came from Gemini or the deterministic fallback. */
export type ResponseSource = 'ai' | 'fallback';

/** Allowed event types. */
export const EventTypeSchema = z.enum([
  'wedding',
  'birthday',
  'conference',
  'corporate',
  'party',
  'meetup',
  'other',
]);

/** Validated event input submitted by the client. */
export const EventInputSchema = z
  .strictObject({
    eventType: EventTypeSchema,
    eventDate: IsoDateSchema,
    budget: z.number().int().min(EVENT.minBudget).max(EVENT.maxBudget),
    guests: z.number().int().min(EVENT.minGuests).max(EVENT.maxGuests),
    notes: z.string().trim().max(EVENT.maxNotesChars).optional(),
    today: IsoDateSchema,
  })
  .refine(
    (d) => d.eventDate >= d.today && d.eventDate <= addYearsIso(d.today, EVENT.maxYearsAhead),
    { error: 'Event date must be between today and 3 years ahead', path: ['eventDate'] },
  );

/** One Mastermind task assignment. */
export const MastermindTaskSchema = z.strictObject({
  id: z.string().trim().min(1).max(EVENT.maxTextChars),
  workstream: WorkstreamSchema,
  title: z.string().trim().min(1).max(EVENT.maxTextChars),
  instructions: z.string().trim().min(1).max(EVENT.maxTextChars),
});

/** One Devil's Advocate issue. */
export const IssueSchema = z.strictObject({
  code: z.string().trim().min(1).max(EVENT.maxTextChars),
  severity: z.enum(['error', 'warning']),
  message: z.string().trim().min(1).max(EVENT.maxTextChars),
  workstream: WorkstreamSchema,
});

/** One schedule item in a request payload. */
export const ScheduleItemSchema = z.strictObject({
  id: z.string().trim().min(1).max(EVENT.maxTextChars),
  date: IsoDateSchema,
  title: z.string().trim().min(1).max(EVENT.maxTextChars),
  phase: SchedulePhaseSchema,
});

/** One budget line in a request payload. */
export const BudgetLineSchema = z.strictObject({
  category: z.string().trim().min(1).max(EVENT.maxTextChars),
  amount: z.number().int().min(0).max(EVENT.maxBudget),
  note: z.string().trim().max(EVENT.maxTextChars),
});

/** One checklist item in a request payload. */
export const ChecklistItemSchema = z.strictObject({
  id: z.string().trim().min(1).max(EVENT.maxTextChars),
  text: z.string().trim().min(1).max(EVENT.maxTextChars),
  dueDate: IsoDateSchema,
});

/** Discriminated union for a workstream deliverable artifact. */
export const ArtifactSchema = z.discriminatedUnion('workstream', [
  z.strictObject({
    workstream: z.literal('schedule'),
    items: z.array(ScheduleItemSchema).max(EVENT.maxScheduleItems),
  }),
  z.strictObject({
    workstream: z.literal('budget'),
    lines: z.array(BudgetLineSchema).max(EVENT.maxBudgetLines),
  }),
  z.strictObject({
    workstream: z.literal('checklist'),
    items: z.array(ChecklistItemSchema).max(EVENT.maxChecklistItems),
  }),
]);

/** Request body for `/api/mastermind`. */
export const MastermindRequestSchema = z.strictObject({ input: EventInputSchema });

/** Parsed `/api/mastermind` request. */
export type MastermindRequest = z.infer<typeof MastermindRequestSchema>;

/** Request body for `/api/workhorse`. */
export const WorkhorseRequestSchema = z.strictObject({
  input: EventInputSchema,
  task: MastermindTaskSchema,
  feedback: z.array(IssueSchema).max(MAX_FEEDBACK_ISSUES),
  previous: ArtifactSchema.optional(),
});

/** Parsed `/api/workhorse` request. */
export type WorkhorseRequest = z.infer<typeof WorkhorseRequestSchema>;

/** Request body for `/api/critic`. */
export const CriticRequestSchema = z.strictObject({
  input: EventInputSchema,
  artifact: ArtifactSchema,
});

/** Parsed `/api/critic` request. */
export type CriticRequest = z.infer<typeof CriticRequestSchema>;

/** `/api/mastermind` response. */
export interface MastermindResponse {
  readonly source: ResponseSource;
  readonly plan: MastermindPlan;
}

/** `/api/workhorse` response. */
export interface WorkhorseResponse {
  readonly source: ResponseSource;
  readonly artifact: Artifact;
}

/** `/api/critic` response. */
export interface CriticResponse {
  readonly source: ResponseSource;
  readonly issues: readonly Issue[];
}
