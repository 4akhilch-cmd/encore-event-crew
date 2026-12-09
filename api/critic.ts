/**
 * @module api/critic
 * POST `/api/critic` — Devil's Advocate AI reviewer that adds up to 3
 * warning-only blind-spot issues to a draft workstream artifact.
 */
import { EVENT } from '../src/config';
import type { EventInput, Issue } from '../src/core/types';
import { clampEventInputToday } from '../src/lib/agent-utils';
import type { TtlLruCache } from '../src/lib/cache';
import {
  classifyFallbackReason,
  createGeminiClient,
  logAiFallback,
  type GeminiClient,
} from '../src/lib/gemini';
import { createPostHandler, type ApiHandler } from '../src/lib/http';
import { buildCriticPrompt, DEVILS_ADVOCATE_PROMPT } from '../src/lib/prompts';
import type { SlidingWindowRateLimiter } from '../src/lib/ratelimit';
import { sanitiseModelText } from '../src/lib/sanitise';
import {
  CRITIC_GEMINI_SCHEMA,
  CriticModelOutputSchema,
  CriticRequestSchema,
  type CriticRequest,
  type CriticResponse,
} from '../src/lib/schemas';

/** Vercel serverless function configuration. */
export const config = { maxDuration: 30 };

/** Injectable dependencies for testing `/api/critic`. */
export interface CriticHandlerDeps {
  readonly getClient?: () => GeminiClient | null;
  readonly cache?: TtlLruCache<CriticResponse>;
  readonly rateLimiter?: SlidingWindowRateLimiter;
  readonly now?: () => Date;
}

/** Builds the deterministic fallback response (no AI warnings). */
function fallback(reason: Parameters<typeof logAiFallback>[1]): CriticResponse {
  logAiFallback('critic', reason);
  return { source: 'fallback', issues: [] };
}

/** Maps sanitised critic output into at most one `AI_BLOCKER` error plus `AI_REVIEW` warnings. */
function mapCriticIssues(
  raw: readonly { readonly message: string; readonly blocking: boolean }[],
  workstream: CriticRequest['artifact']['workstream'],
): Issue[] {
  const issues: Issue[] = [];
  let blockerUsed = false;
  for (const item of raw) {
    const message = sanitiseModelText(item.message, EVENT.maxTextChars);
    if (message.length === 0) continue;
    const isBlocker = item.blocking && !blockerUsed;
    if (isBlocker) blockerUsed = true;
    issues.push({
      code: isBlocker ? 'AI_BLOCKER' : 'AI_REVIEW',
      severity: isBlocker ? 'error' : 'warning',
      message,
      workstream,
    });
    if (issues.length >= EVENT.maxAiIssues) break;
  }
  return issues;
}

/** Executes one `/api/critic` call with deterministic fallback. */
async function executeCritic(
  req: CriticRequest,
  input: EventInput,
  client: GeminiClient | null,
): Promise<CriticResponse> {
  if (!client) return fallback('no_key');
  try {
    const out = await client.generateJson(
      buildCriticPrompt(input, req.artifact),
      CRITIC_GEMINI_SCHEMA,
      CriticModelOutputSchema,
      DEVILS_ADVOCATE_PROMPT,
    );
    return { source: 'ai', issues: mapCriticIssues(out.issues, req.artifact.workstream) };
  } catch (error: unknown) {
    return fallback(classifyFallbackReason(error));
  }
}

/** Creates the `/api/critic` HTTP handler. */
export function createCriticHandler(deps: CriticHandlerDeps = {}): ApiHandler {
  const getClient = deps.getClient ?? (() => createGeminiClient());
  const now = deps.now ?? (() => new Date());
  return createPostHandler<CriticRequest, CriticResponse>({
    namespace: 'critic',
    schema: CriticRequestSchema,
    ...(deps.cache ? { cache: deps.cache } : {}),
    ...(deps.rateLimiter ? { rateLimiter: deps.rateLimiter } : {}),
    handler: (req) => executeCritic(req, clampEventInputToday(req.input, now()), getClient()),
  });
}

export default createCriticHandler();
