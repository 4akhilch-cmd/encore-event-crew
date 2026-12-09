/**
 * @module lib/domain-schemas
 * Domain-level Zod schemas for event inputs, tasks, issues, and workstream
 * deliverable artifacts.
 */
import { z } from 'zod';
import { CORE_TIME, EVENT } from '../config';
import {
  IsoDateSchema,
  parseIsoParts,
  SchedulePhaseSchema,
  WorkstreamSchema,
} from './model-schemas';

/** Returns the ISO date `years` calendar years after `iso`. */
function addYearsIso(iso: string, years: number): string {
  const [y, m, d] = parseIsoParts(iso);
  return new Date(Date.UTC(y + years, m - 1, d)).toISOString().slice(0, CORE_TIME.isoDateLength);
}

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
