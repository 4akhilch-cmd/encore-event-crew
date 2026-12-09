/**
 * @module lib/schemas
 * Shared API request schemas and response types, re-exporting domain schemas,
 * model-output Zod schemas, and Gemini `Schema` objects.
 */
import { z } from 'zod';
import { EVENT } from '../config';
import type { Artifact, Issue, MastermindPlan } from '../core/types';
import {
  ArtifactSchema,
  BudgetLineSchema,
  ChecklistItemSchema,
  EventInputSchema,
  EventTypeSchema,
  IssueSchema,
  MastermindTaskSchema,
  ScheduleItemSchema,
} from './domain-schemas';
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
  SchedulePhaseSchema,
  WorkhorseBudgetModelOutputSchema,
  WorkhorseChecklistModelOutputSchema,
  WorkhorseScheduleModelOutputSchema,
  WorkstreamSchema,
  type CriticModelOutput,
  type MastermindModelOutput,
} from './model-schemas';

export {
  ArtifactSchema,
  BudgetLineSchema,
  ChecklistItemSchema,
  CRITIC_GEMINI_SCHEMA,
  CriticModelOutputSchema,
  EventInputSchema,
  EventTypeSchema,
  IsoDateSchema,
  IssueSchema,
  MASTERMIND_GEMINI_SCHEMA,
  MastermindModelOutputSchema,
  MastermindTaskSchema,
  ScheduleItemSchema,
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

/** Whether a response came from Gemini or the deterministic fallback. */
export type ResponseSource = 'ai' | 'fallback';

/** Request body for `/api/mastermind`. */
export const MastermindRequestSchema = z.strictObject({ input: EventInputSchema });

/** Parsed `/api/mastermind` request. */
export type MastermindRequest = z.infer<typeof MastermindRequestSchema>;

/** Request body for `/api/workhorse`. */
export const WorkhorseRequestSchema = z.strictObject({
  input: EventInputSchema,
  task: MastermindTaskSchema,
  feedback: z.array(IssueSchema).max(EVENT.maxFeedbackIssues),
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
