/**
 * @module api/solo
 * POST `/api/solo` — single plain Gemini call with a generic prompt, NO critic,
 * and NO deterministic repair. Falls back to `buildNaiveSoloPlan` ("offline sample")
 * when no API key is configured or Gemini fails.
 */
import { EVENT } from '../src/config';
import { buildNaiveSoloPlan } from '../src/core/ag1/naive-plan';
import type { EventInput } from '../src/core/types';
import { createAgentEndpoint, type AgentHandlerDeps } from '../src/lib/agent-utils';
import {
  SOLO_GEMINI_SCHEMA,
  SoloModelOutputSchema,
  SoloRequestSchema,
  type SoloRequest,
  type SoloResponse,
} from '../src/lib/ag1/solo-schemas';
import {
  classifyFallbackReason,
  logAiFallback,
  type FallbackReason,
  type GeminiClient,
} from '../src/lib/gemini';
import type { ApiHandler } from '../src/lib/http';
import { SYSTEM_INSTRUCTION } from '../src/lib/prompts';
import { sanitiseModelText, wrapUserInput } from '../src/lib/sanitise';

/** Vercel serverless function configuration. */
export const config = { maxDuration: 30 };

/** Injectable dependencies for testing `/api/solo`. */
export type SoloHandlerDeps = AgentHandlerDeps<SoloResponse>;

function buildSoloPrompt(input: EventInput): string {
  const parts = [
    'Plan this event: schedule, budget, checklist.',
    `Event type: ${input.eventType}, Date: ${input.eventDate}, Budget: ₹${String(input.budget)}, Guests: ${String(input.guests)}.`,
  ];
  if (input.city) parts.push(`City: ${input.city}`);
  if (input.venue) parts.push(`Venue: ${input.venue}`);
  if (input.notes?.trim()) parts.push(wrapUserInput(input.notes, EVENT.maxNotesChars));
  return parts.join('\n');
}

function offlineFallback(input: EventInput, reason: FallbackReason): SoloResponse {
  logAiFallback('solo', reason);
  const naive = buildNaiveSoloPlan(input);
  return { source: 'fallback', label: 'offline sample', ...naive };
}

async function executeSolo(
  _req: SoloRequest,
  input: EventInput,
  client: GeminiClient | null,
): Promise<SoloResponse> {
  if (!client) return offlineFallback(input, 'no_key');
  try {
    const out = await client.generateJson(
      buildSoloPrompt(input),
      SOLO_GEMINI_SCHEMA,
      SoloModelOutputSchema,
      SYSTEM_INSTRUCTION,
    );
    return {
      source: 'ai',
      label: 'ai',
      schedule: out.schedule.map((item, idx) => ({
        id: `solo-s-${String(idx + 1)}`,
        date: item.date,
        title: sanitiseModelText(item.title, EVENT.maxTextChars),
        phase: item.phase,
      })),
      budget: out.budget.map((line) => ({
        category: sanitiseModelText(line.category, EVENT.maxTextChars),
        amount: Math.round(line.amount),
        note: sanitiseModelText(line.note, EVENT.maxTextChars),
      })),
      checklist: out.checklist.map((item, idx) => ({
        id: `solo-c-${String(idx + 1)}`,
        text: sanitiseModelText(item.text, EVENT.maxTextChars),
        dueDate: item.dueDate,
      })),
    };
  } catch (error: unknown) {
    return offlineFallback(input, classifyFallbackReason(error));
  }
}

/**
 * Creates the `/api/solo` HTTP handler.
 * @param deps Optional dependency overrides for tests.
 * @returns Configured {@link ApiHandler}.
 */
export function createSoloHandler(deps: SoloHandlerDeps = {}): ApiHandler {
  return createAgentEndpoint(
    { namespace: 'solo', schema: SoloRequestSchema, execute: executeSolo },
    deps,
  );
}

export default createSoloHandler();
