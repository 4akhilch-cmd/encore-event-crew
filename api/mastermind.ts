/**
 * @module api/mastermind
 * POST `/api/mastermind` — breaks an event into 3 workstream tasks using
 * Gemini with strict JSON schema validation and deterministic fallback.
 */
import { EVENT } from '../src/config';
import { baselineMastermind } from '../src/core/baseline';
import type { EventInput, MastermindPlan, MastermindTask } from '../src/core/types';
import { createAgentEndpoint, type AgentHandlerDeps } from '../src/lib/agent-utils';
import {
  classifyFallbackReason,
  logAiFallback,
  type FallbackReason,
  type GeminiClient,
} from '../src/lib/gemini';
import type { ApiHandler } from '../src/lib/http';
import { buildMastermindPrompt, MASTERMIND_PROMPT } from '../src/lib/prompts';
import { sanitiseModelText } from '../src/lib/sanitise';
import {
  MASTERMIND_GEMINI_SCHEMA,
  MastermindModelOutputSchema,
  MastermindRequestSchema,
  type MastermindModelOutput,
  type MastermindRequest,
  type MastermindResponse,
} from '../src/lib/schemas';

const REQUIRED_WORKSTREAM_COUNT = 3;

/** Vercel serverless function configuration. */
export const config = { maxDuration: 30 };

/** Injectable dependencies for testing `/api/mastermind`. */
export type MastermindHandlerDeps = AgentHandlerDeps<MastermindResponse>;

/** Builds the deterministic fallback response. */
function fallback(input: EventInput, reason: FallbackReason): MastermindResponse {
  logAiFallback('mastermind', reason);
  return { source: 'fallback', plan: baselineMastermind(input) };
}

/** Sanitises model output and attaches stable task ids, or returns `null` if invalid. */
function sanitisePlan(raw: MastermindModelOutput): MastermindPlan | null {
  const summary = sanitiseModelText(raw.summary, EVENT.maxTextChars);
  if (summary.length === 0) return null;
  const tasks: MastermindTask[] = [];
  const seen = new Set<string>();
  for (const item of raw.tasks) {
    const title = sanitiseModelText(item.title, EVENT.maxTextChars);
    const instructions = sanitiseModelText(item.instructions, EVENT.maxTextChars);
    if (title.length === 0 || instructions.length === 0 || seen.has(item.workstream)) return null;
    seen.add(item.workstream);
    tasks.push({ id: `task-${item.workstream}`, workstream: item.workstream, title, instructions });
  }
  return tasks.length === REQUIRED_WORKSTREAM_COUNT ? { summary, tasks } : null;
}

/** Executes one `/api/mastermind` call with deterministic fallback. */
async function executeMastermind(
  _req: MastermindRequest,
  input: EventInput,
  client: GeminiClient | null,
): Promise<MastermindResponse> {
  if (!client) return fallback(input, 'no_key');
  try {
    const out = await client.generateJson(
      buildMastermindPrompt(input),
      MASTERMIND_GEMINI_SCHEMA,
      MastermindModelOutputSchema,
      MASTERMIND_PROMPT,
    );
    const plan = sanitisePlan(out);
    return plan ? { source: 'ai', plan } : fallback(input, 'schema');
  } catch (error: unknown) {
    return fallback(input, classifyFallbackReason(error));
  }
}

/**
 * Creates the `/api/mastermind` HTTP handler.
 *
 * @param deps - Optional dependency overrides for tests.
 * @returns Configured {@link ApiHandler}.
 */
export function createMastermindHandler(deps: MastermindHandlerDeps = {}): ApiHandler {
  return createAgentEndpoint(
    { namespace: 'mastermind', schema: MastermindRequestSchema, execute: executeMastermind },
    deps,
  );
}

export default createMastermindHandler();
