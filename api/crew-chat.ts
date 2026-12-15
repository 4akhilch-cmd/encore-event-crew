/**
 * @module api/crew-chat
 * POST `/api/crew-chat` — assists the deterministic brief parser with missing
 * fields (`mode: 'extract'`) and writes a one-sentence explanation for a
 * code-computed what-if diff (`mode: 'explain-whatif'`).
 */
import { API, EVENT } from '../src/config';
import {
  CrewChatRequestSchema,
  EXPLAIN_GEMINI_SCHEMA,
  ExplainModelOutputSchema,
  EXTRACT_GEMINI_SCHEMA,
  ExtractModelOutputSchema,
  PartialBriefFieldsSchema,
  type CrewChatRequest,
  type CrewChatResponse,
  type ValidatedBriefFields,
} from '../src/lib/ag1/crew-chat-schemas';
import type { AgentHandlerDeps } from '../src/lib/agent-utils';
import {
  classifyFallbackReason,
  createGeminiClient,
  logAiFallback,
  type GeminiClient,
} from '../src/lib/gemini';
import { createPostHandler, type ApiHandler } from '../src/lib/http';
import { SYSTEM_INSTRUCTION } from '../src/lib/prompts';
import { sanitiseModelText, wrapUserInput } from '../src/lib/sanitise';

/** Vercel serverless function configuration. */
export const config = { maxDuration: 30 };

/** Injectable dependencies for testing `/api/crew-chat`. */
export type CrewChatHandlerDeps = AgentHandlerDeps<CrewChatResponse>;

const EXTRACT_SYSTEM = [
  'Extract ONLY missing event-planning fields from the user brief into JSON.',
  'Never invent fields not implied by the text. Omit uncertain fields.',
  'eventDate must be YYYY-MM-DD between today and 3 years ahead. startTime must be 24h HH:MM.',
  SYSTEM_INSTRUCTION,
].join(' ');

const EXPLAIN_SYSTEM = [
  'Write ONE short, friendly, plain-text sentence explaining the provided event what-if numbers.',
  'Use ONLY the numbers given in the facts. Under 180 characters.',
  SYSTEM_INSTRUCTION,
].join(' ');

function sanitiseExtractedFields(
  raw: Record<string, unknown>,
  alreadyParsed: ValidatedBriefFields | undefined,
  today: string,
): ValidatedBriefFields {
  const candidate: Record<string, unknown> = {};
  const keys: readonly (keyof ValidatedBriefFields)[] = [
    'eventType',
    'eventDate',
    'budget',
    'guests',
    'city',
    'venue',
    'startTime',
  ];
  for (const key of keys) {
    if (alreadyParsed?.[key] !== undefined) continue;
    const value = raw[key];
    if (value === undefined) continue;
    candidate[key] = typeof value === 'number' ? Math.round(value) : value;
  }
  const checked = PartialBriefFieldsSchema.safeParse(candidate);
  if (!checked.success) return {};
  const data = checked.data;
  const maxYear = Number(today.slice(0, 4)) + EVENT.maxYearsAhead;
  const maxDate = `${String(maxYear)}${today.slice(4)}`;
  if (data.eventDate && (data.eventDate < today || data.eventDate > maxDate)) {
    const { eventDate: omitted, ...rest } = data;
    return omitted ? rest : data;
  }
  return data;
}

async function handleExtract(
  req: Extract<CrewChatRequest, { mode: 'extract' }>,
  client: GeminiClient | null,
): Promise<CrewChatResponse> {
  if (!client) {
    logAiFallback('crew-chat', 'no_key');
    return { source: 'fallback', mode: 'extract', fields: {} };
  }
  try {
    const missing = (
      ['eventType', 'eventDate', 'budget', 'guests', 'city', 'venue', 'startTime'] as const
    ).filter((k) => req.alreadyParsed?.[k] === undefined);
    if (missing.length === 0) return { source: 'fallback', mode: 'extract', fields: {} };
    const prompt = [
      `Today: ${req.today}`,
      `Only fill these missing fields if clearly present: ${missing.join(', ')}.`,
      wrapUserInput(req.text, API.maxUserInputChars),
    ].join('\n');
    const out = await client.generateJson(
      prompt,
      EXTRACT_GEMINI_SCHEMA,
      ExtractModelOutputSchema,
      EXTRACT_SYSTEM,
    );
    const fields = sanitiseExtractedFields(out, req.alreadyParsed, req.today);
    return { source: 'ai', mode: 'extract', fields };
  } catch (error: unknown) {
    logAiFallback('crew-chat', classifyFallbackReason(error));
    return { source: 'fallback', mode: 'extract', fields: {} };
  }
}

async function handleExplain(
  req: Extract<CrewChatRequest, { mode: 'explain-whatif' }>,
  client: GeminiClient | null,
): Promise<CrewChatResponse> {
  if (!client) {
    logAiFallback('crew-chat', 'no_key');
    return { source: 'fallback', mode: 'explain-whatif', sentence: req.fallbackSentence };
  }
  try {
    const prompt = [
      `Computed facts: ${req.facts}`,
      `User question:\n${wrapUserInput(req.question, API.maxUserInputChars)}`,
      'Return JSON with one plain-text sentence explaining the impact.',
    ].join('\n\n');
    const out = await client.generateJson(
      prompt,
      EXPLAIN_GEMINI_SCHEMA,
      ExplainModelOutputSchema,
      EXPLAIN_SYSTEM,
    );
    const sentence = sanitiseModelText(out.sentence, API.maxAnswerChars) || req.fallbackSentence;
    return { source: 'ai', mode: 'explain-whatif', sentence };
  } catch (error: unknown) {
    logAiFallback('crew-chat', classifyFallbackReason(error));
    return { source: 'fallback', mode: 'explain-whatif', sentence: req.fallbackSentence };
  }
}

/**
 * Creates the `/api/crew-chat` HTTP handler.
 * @param deps Optional dependency overrides for tests.
 * @returns Configured {@link ApiHandler}.
 */
export function createCrewChatHandler(deps: CrewChatHandlerDeps = {}): ApiHandler {
  const getClient = deps.getClient ?? (() => createGeminiClient());
  return createPostHandler<CrewChatRequest, CrewChatResponse>({
    namespace: 'crew-chat',
    schema: CrewChatRequestSchema,
    ...(deps.cache ? { cache: deps.cache } : {}),
    ...(deps.rateLimiter ? { rateLimiter: deps.rateLimiter } : {}),
    handler: (req) =>
      req.mode === 'extract' ? handleExtract(req, getClient()) : handleExplain(req, getClient()),
  });
}

export default createCrewChatHandler();
