/**
 * @module lib/ag1/solo-schemas
 * Reuses Encore's existing EventInput and Workhorse schemas for `/api/solo`.
 */
import { Type, type Schema } from '@google/genai';
import { z } from 'zod';
import type { BudgetLine, ChecklistItem, ScheduleItem } from '../../core/types';
import {
  EventInputSchema,
  WORKHORSE_BUDGET_GEMINI_SCHEMA,
  WORKHORSE_CHECKLIST_GEMINI_SCHEMA,
  WORKHORSE_SCHEDULE_GEMINI_SCHEMA,
  WorkhorseBudgetModelOutputSchema,
  WorkhorseChecklistModelOutputSchema,
  WorkhorseScheduleModelOutputSchema,
  type ResponseSource,
} from '../schemas';

/** Request body for `/api/solo`. */
export const SoloRequestSchema = z.strictObject({ input: EventInputSchema });

/** Parsed `/api/solo` request. */
export type SoloRequest = z.infer<typeof SoloRequestSchema>;

/** Raw single-shot Gemini output schema combining all three deliverables. */
export const SoloModelOutputSchema = z.object({
  schedule: WorkhorseScheduleModelOutputSchema.shape.items,
  budget: WorkhorseBudgetModelOutputSchema.shape.lines,
  checklist: WorkhorseChecklistModelOutputSchema.shape.items,
});

/**
 * Reads a named property from a Gemini `Schema` object, falling back to an array schema.
 * @param schema Parent Gemini schema.
 * @param key Property name.
 * @returns Child property schema.
 */
export function getSchemaProperty(schema: Schema, key: string): Schema {
  return schema.properties?.[key] ?? { type: Type.ARRAY };
}

/** Gemini responseSchema reusing the existing Workhorse item schemas. */
export const SOLO_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['schedule', 'budget', 'checklist'],
  properties: {
    schedule: getSchemaProperty(WORKHORSE_SCHEDULE_GEMINI_SCHEMA, 'items'),
    budget: getSchemaProperty(WORKHORSE_BUDGET_GEMINI_SCHEMA, 'lines'),
    checklist: getSchemaProperty(WORKHORSE_CHECKLIST_GEMINI_SCHEMA, 'items'),
  },
};

/** Response payload returned by `/api/solo`. */
export interface SoloResponse {
  readonly source: ResponseSource;
  readonly label: 'ai' | 'offline sample';
  readonly schedule: readonly ScheduleItem[];
  readonly budget: readonly BudgetLine[];
  readonly checklist: readonly ChecklistItem[];
}
