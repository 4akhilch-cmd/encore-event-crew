/**
 * @module lib/gemini
 * Server-side Gemini client built on `@google/genai` (SPEC sections 2, 3 and 5).
 * Pins `apiVersion: 'v1beta'`, enforces a 10 s total budget, retries once on
 * 429/503 (falling back once to the fallback model on overload), and retries
 * once on invalid JSON / Zod schema output within the same timeout budget.
 */
import { GoogleGenAI, type Schema } from '@google/genai';
import type { z } from 'zod';
import { API } from '../config';
import { runEmbedCall, runGroundedCall, runJsonCall, type SdkCallContext } from './gemini-calls';
import {
  classifyFallbackReason,
  getGeminiConfig,
  logAiFallback,
  type FallbackReason,
  type GeminiEnvConfig,
} from './gemini-helpers';
import {
  cosineSimilarity,
  extractGroundingSources,
  normaliseCosine,
  type GroundedSearchResult,
  type GroundedSource,
} from './gemini-utils';
import { SYSTEM_INSTRUCTION } from './prompts';

export {
  classifyFallbackReason,
  cosineSimilarity,
  extractGroundingSources,
  getGeminiConfig,
  logAiFallback,
  normaliseCosine,
  type FallbackReason,
  type GeminiEnvConfig,
  type GroundedSearchResult,
  type GroundedSource,
};

/** Typed Gemini client interface used by all API handlers. */
export interface GeminiClient {
  readonly model: string;
  readonly embedModel: string;
  generateJson<T>(
    prompt: string,
    responseSchema: Schema,
    zodSchema: z.ZodType<T>,
    systemInstruction?: string,
  ): Promise<T>;
  generateGroundedSearch(prompt: string, systemInstruction?: string): Promise<GroundedSearchResult>;
  embedTexts(texts: readonly string[]): Promise<number[][]>;
}

/** Optional overrides for {@link createGeminiClient} (mainly for tests). */
export interface GeminiClientOptions {
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly timeoutMs?: number;
  readonly retryDelayMs?: number;
}

/**
 * Creates a typed Gemini client pinned to `v1beta`, or returns `null` when key is unset.
 *
 * @param options - Optional environment, timeout, and retry overrides.
 * @returns Configured {@link GeminiClient} or `null` if `GEMINI_API_KEY` is missing.
 */
export function createGeminiClient(options: GeminiClientOptions = {}): GeminiClient | null {
  const config = getGeminiConfig(options.env);
  if (config.apiKey === null) return null;
  const ctx: SdkCallContext = {
    ai: new GoogleGenAI({ apiKey: config.apiKey, apiVersion: API.geminiApiVersion }),
    model: config.model,
    fallbackModel: config.fallbackModel,
    embedModel: config.embedModel,
    timeoutMs: options.timeoutMs ?? API.geminiTimeoutMs,
    retryDelayMs: options.retryDelayMs ?? API.retryDelayMs,
  };
  return {
    model: config.model,
    embedModel: config.embedModel,
    generateJson: (prompt, responseSchema, zodSchema, systemInstruction = SYSTEM_INSTRUCTION) =>
      runJsonCall(ctx, prompt, responseSchema, zodSchema, systemInstruction),
    generateGroundedSearch: (prompt, systemInstruction = SYSTEM_INSTRUCTION) =>
      runGroundedCall(ctx, prompt, systemInstruction),
    embedTexts: (texts) => runEmbedCall(ctx, texts),
  };
}
