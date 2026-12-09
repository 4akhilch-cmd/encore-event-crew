/**
 * @module api/workhorse
 * POST `/api/workhorse` — produces or revises one workstream artifact
 * (schedule, budget, or checklist) using Gemini with deterministic fallback.
 */
import { EVENT } from '../src/config';
import { baselineArtifact } from '../src/core/baseline';
import type {
  Artifact,
  BudgetLine,
  ChecklistItem,
  EventInput,
  ScheduleItem,
  Workstream,
} from '../src/core/types';
import { clampEventInputToday } from '../src/lib/agent-utils';
import type { TtlLruCache } from '../src/lib/cache';
import {
  classifyFallbackReason,
  createGeminiClient,
  logAiFallback,
  type GeminiClient,
} from '../src/lib/gemini';
import { createPostHandler, type ApiHandler } from '../src/lib/http';
import { buildWorkhorsePrompt, WORKHORSE_PROMPT } from '../src/lib/prompts';
import type { SlidingWindowRateLimiter } from '../src/lib/ratelimit';
import { sanitiseModelText } from '../src/lib/sanitise';
import {
  WORKHORSE_BUDGET_GEMINI_SCHEMA,
  WORKHORSE_CHECKLIST_GEMINI_SCHEMA,
  WORKHORSE_SCHEDULE_GEMINI_SCHEMA,
  WorkhorseBudgetModelOutputSchema,
  WorkhorseChecklistModelOutputSchema,
  WorkhorseRequestSchema,
  WorkhorseScheduleModelOutputSchema,
  type WorkhorseRequest,
  type WorkhorseResponse,
} from '../src/lib/schemas';

/** Vercel serverless function configuration. */
export const config = { maxDuration: 30 };

/** Injectable dependencies for testing `/api/workhorse`. */
export interface WorkhorseHandlerDeps {
  readonly getClient?: () => GeminiClient | null;
  readonly cache?: TtlLruCache<WorkhorseResponse>;
  readonly rateLimiter?: SlidingWindowRateLimiter;
  readonly now?: () => Date;
}

/** Builds the deterministic fallback response for a workstream. */
function fallback(
  input: EventInput,
  workstream: Workstream,
  reason: Parameters<typeof logAiFallback>[1],
): WorkhorseResponse {
  logAiFallback('workhorse', reason);
  return { source: 'fallback', artifact: baselineArtifact(input, workstream) };
}

/** Calls Gemini for a schedule artifact, sanitises strings, and attaches `sched-*` ids. */
async function runSchedule(client: GeminiClient, prompt: string): Promise<Artifact | null> {
  const out = await client.generateJson(
    prompt,
    WORKHORSE_SCHEDULE_GEMINI_SCHEMA,
    WorkhorseScheduleModelOutputSchema,
    WORKHORSE_PROMPT,
  );
  const items: ScheduleItem[] = [];
  for (const item of out.items) {
    const title = sanitiseModelText(item.title, EVENT.maxTextChars);
    if (title.length === 0) continue;
    items.push({
      id: `sched-${String(items.length + 1)}`,
      date: item.date,
      title,
      phase: item.phase,
    });
  }
  return items.length > 0 ? { workstream: 'schedule', items } : null;
}

/** Calls Gemini for a budget artifact, sanitises text, and rounds amounts to integers. */
async function runBudget(client: GeminiClient, prompt: string): Promise<Artifact | null> {
  const out = await client.generateJson(
    prompt,
    WORKHORSE_BUDGET_GEMINI_SCHEMA,
    WorkhorseBudgetModelOutputSchema,
    WORKHORSE_PROMPT,
  );
  const lines: BudgetLine[] = [];
  for (const line of out.lines) {
    const category = sanitiseModelText(line.category, EVENT.maxTextChars);
    if (category.length === 0) continue;
    const note = sanitiseModelText(line.note, EVENT.maxTextChars);
    lines.push({ category, amount: Math.round(line.amount), note });
  }
  return lines.length > 0 ? { workstream: 'budget', lines } : null;
}

/** Calls Gemini for a checklist artifact, sanitises strings, and attaches `check-*` ids. */
async function runChecklist(client: GeminiClient, prompt: string): Promise<Artifact | null> {
  const out = await client.generateJson(
    prompt,
    WORKHORSE_CHECKLIST_GEMINI_SCHEMA,
    WorkhorseChecklistModelOutputSchema,
    WORKHORSE_PROMPT,
  );
  const items: ChecklistItem[] = [];
  for (const item of out.items) {
    const text = sanitiseModelText(item.text, EVENT.maxTextChars);
    if (text.length === 0) continue;
    items.push({ id: `check-${String(items.length + 1)}`, text, dueDate: item.dueDate });
  }
  return items.length > 0 ? { workstream: 'checklist', items } : null;
}

/** Executes one `/api/workhorse` call with deterministic fallback. */
async function executeWorkhorse(
  req: WorkhorseRequest,
  input: EventInput,
  client: GeminiClient | null,
): Promise<WorkhorseResponse> {
  const workstream = req.task.workstream;
  if (!client) return fallback(input, workstream, 'no_key');
  try {
    const prompt = buildWorkhorsePrompt(input, req.task, req.feedback, req.previous);
    const artifact =
      workstream === 'schedule'
        ? await runSchedule(client, prompt)
        : workstream === 'budget'
          ? await runBudget(client, prompt)
          : await runChecklist(client, prompt);
    return artifact ? { source: 'ai', artifact } : fallback(input, workstream, 'schema');
  } catch (error: unknown) {
    return fallback(input, workstream, classifyFallbackReason(error));
  }
}

/** Creates the `/api/workhorse` HTTP handler. */
export function createWorkhorseHandler(deps: WorkhorseHandlerDeps = {}): ApiHandler {
  const getClient = deps.getClient ?? (() => createGeminiClient());
  const now = deps.now ?? (() => new Date());
  return createPostHandler<WorkhorseRequest, WorkhorseResponse>({
    namespace: 'workhorse',
    schema: WorkhorseRequestSchema,
    ...(deps.cache ? { cache: deps.cache } : {}),
    ...(deps.rateLimiter ? { rateLimiter: deps.rateLimiter } : {}),
    handler: (req) => executeWorkhorse(req, clampEventInputToday(req.input, now()), getClient()),
  });
}

export default createWorkhorseHandler();
