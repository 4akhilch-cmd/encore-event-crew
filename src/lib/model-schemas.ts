/**
 * @module lib/model-schemas
 * Strict Zod schemas validating raw JSON output returned by Gemini for
 * Mastermind, Workhorse (schedule, budget, checklist), and Devil's Advocate.
 */
import { z } from 'zod';
import { CORE_TIME, EVENT } from '../config';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Splits a validated `YYYY-MM-DD` string into numeric `[year, month, day]`.
 *
 * @param value - ISO calendar date string.
 * @returns Tuple of `[year, month, day]` integers.
 */
export function parseIsoParts(value: string): readonly [number, number, number] {
  return [Number(value.slice(0, 4)), Number(value.slice(5, 7)), Number(value.slice(8, 10))];
}

/**
 * True when `value` is a real calendar date formatted as `YYYY-MM-DD`.
 *
 * @param value - Candidate date string.
 * @returns Whether `value` is a valid ISO calendar date.
 */
export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = parseIsoParts(value);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Allowed workstreams. */
export const WorkstreamSchema = z.enum(['schedule', 'budget', 'checklist']);

/** Allowed schedule phases. */
export const SchedulePhaseSchema = z.enum(['planning', 'booking', 'final-week', 'event-day']);

/** Strict `YYYY-MM-DD` calendar date schema. */
export const IsoDateSchema = z
  .string()
  .max(CORE_TIME.isoDateLength)
  .refine(isValidIsoDate, { error: 'Invalid ISO date' });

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
    .length(EVENT.workstreamCount),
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
        blocking: z.boolean(),
      }),
    )
    .max(EVENT.maxAiIssues),
});

/** Parsed Critic model output. */
export type CriticModelOutput = z.infer<typeof CriticModelOutputSchema>;
