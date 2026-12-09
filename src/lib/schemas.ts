/**
 * @module lib/schemas
 * Shared response types, zod validation schemas and Gemini JSON schemas for the API.
 */
import { Type, type Schema } from '@google/genai';
import { z } from 'zod';
import { API, EVENT } from '../config';
import type { Artifact, Issue, MastermindPlan } from '../core/types';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_CHARS = 10;
const MAX_FEEDBACK_ISSUES = 20;
const MASTERMIND_TASK_COUNT = 3;

/** Splits a validated `YYYY-MM-DD` string into numeric `[year, month, day]`. */
function parseIsoParts(value: string): readonly [number, number, number] {
  return [Number(value.slice(0, 4)), Number(value.slice(5, 7)), Number(value.slice(8, 10))];
}

/** True when `value` is a real calendar date formatted as `YYYY-MM-DD`. */
function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = parseIsoParts(value);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Returns the ISO date `years` calendar years after `iso`. */
function addYearsIso(iso: string, years: number): string {
  const [y, m, d] = parseIsoParts(iso);
  return new Date(Date.UTC(y + years, m - 1, d)).toISOString().slice(0, ISO_DATE_CHARS);
}

/** Whether a response came from Gemini or the deterministic fallback. */
export type ResponseSource = 'ai' | 'fallback';

/** Request body for `/api/ask`. Unknown fields are rejected. */
export const AskRequestSchema = z.strictObject({
  question: z.string().trim().min(1).max(API.maxUserInputChars),
});

/** Parsed `/api/ask` request. */
export type AskRequest = z.infer<typeof AskRequestSchema>;

/** Schema the model's JSON answer must match. */
export const AskModelOutputSchema = z.strictObject({
  answer: z.string().min(1),
});

/** `/api/ask` response. */
export interface AskResponse {
  readonly source: ResponseSource;
  readonly answer: string;
}

/** Gemini response schema matching {@link AskModelOutputSchema}. */
export const ASK_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['answer'],
  properties: { answer: { type: Type.STRING } },
};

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

/** Allowed workstreams. */
export const WorkstreamSchema = z.enum(['schedule', 'budget', 'checklist']);

/** Allowed schedule phases. */
export const SchedulePhaseSchema = z.enum(['planning', 'booking', 'final-week', 'event-day']);

/** Strict `YYYY-MM-DD` calendar date schema. */
export const IsoDateSchema = z
  .string()
  .max(ISO_DATE_CHARS)
  .refine(isValidIsoDate, { error: 'Invalid ISO date' });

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
export const MastermindRequestSchema = z.strictObject({
  input: EventInputSchema,
});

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

/** Model output schema for `/api/mastermind` (ids are added on the server). */
export const MastermindModelOutputSchema = z.strictObject({
  summary: z.string().trim().min(1).max(EVENT.maxTextChars),
  tasks: z
    .array(
      z.strictObject({
        workstream: WorkstreamSchema,
        title: z.string().trim().min(1).max(EVENT.maxTextChars),
        instructions: z.string().trim().min(1).max(EVENT.maxTextChars),
      }),
    )
    .length(MASTERMIND_TASK_COUNT),
});

/** Parsed Mastermind model output. */
export type MastermindModelOutput = z.infer<typeof MastermindModelOutputSchema>;

/** Model output schema for `/api/workhorse` schedule workstream. */
export const WorkhorseScheduleModelOutputSchema = z.strictObject({
  items: z
    .array(
      z.strictObject({
        date: IsoDateSchema,
        title: z.string().trim().min(1).max(EVENT.maxTextChars),
        phase: SchedulePhaseSchema,
      }),
    )
    .min(1)
    .max(EVENT.maxScheduleItems),
});

/** Model output schema for `/api/workhorse` budget workstream. */
export const WorkhorseBudgetModelOutputSchema = z.strictObject({
  lines: z
    .array(
      z.strictObject({
        category: z.string().trim().min(1).max(EVENT.maxTextChars),
        amount: z.number().min(0).max(EVENT.maxBudget),
        note: z.string().trim().max(EVENT.maxTextChars),
      }),
    )
    .min(1)
    .max(EVENT.maxBudgetLines),
});

/** Model output schema for `/api/workhorse` checklist workstream. */
export const WorkhorseChecklistModelOutputSchema = z.strictObject({
  items: z
    .array(
      z.strictObject({
        text: z.string().trim().min(1).max(EVENT.maxTextChars),
        dueDate: IsoDateSchema,
      }),
    )
    .min(1)
    .max(EVENT.maxChecklistItems),
});

/** Model output schema for `/api/critic`. */
export const CriticModelOutputSchema = z.strictObject({
  issues: z
    .array(
      z.strictObject({
        message: z.string().trim().min(1).max(EVENT.maxTextChars),
      }),
    )
    .max(EVENT.maxAiIssues),
});

/** Parsed Critic model output. */
export type CriticModelOutput = z.infer<typeof CriticModelOutputSchema>;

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

/** Gemini response schema matching {@link MastermindModelOutputSchema}. */
export const MASTERMIND_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['summary', 'tasks'],
  properties: {
    summary: { type: Type.STRING },
    tasks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['workstream', 'title', 'instructions'],
        properties: {
          workstream: { type: Type.STRING, enum: ['schedule', 'budget', 'checklist'] },
          title: { type: Type.STRING },
          instructions: { type: Type.STRING },
        },
      },
    },
  },
};

/** Gemini response schema matching {@link WorkhorseScheduleModelOutputSchema}. */
export const WORKHORSE_SCHEDULE_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['items'],
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['date', 'title', 'phase'],
        properties: {
          date: { type: Type.STRING },
          title: { type: Type.STRING },
          phase: { type: Type.STRING, enum: ['planning', 'booking', 'final-week', 'event-day'] },
        },
      },
    },
  },
};

/** Gemini response schema matching {@link WorkhorseBudgetModelOutputSchema}. */
export const WORKHORSE_BUDGET_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['lines'],
  properties: {
    lines: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['category', 'amount', 'note'],
        properties: {
          category: { type: Type.STRING },
          amount: { type: Type.NUMBER },
          note: { type: Type.STRING },
        },
      },
    },
  },
};

/** Gemini response schema matching {@link WorkhorseChecklistModelOutputSchema}. */
export const WORKHORSE_CHECKLIST_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['items'],
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['text', 'dueDate'],
        properties: {
          text: { type: Type.STRING },
          dueDate: { type: Type.STRING },
        },
      },
    },
  },
};

/** Gemini response schema matching {@link CriticModelOutputSchema}. */
export const CRITIC_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['issues'],
  properties: {
    issues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['message'],
        properties: { message: { type: Type.STRING } },
      },
    },
  },
};
