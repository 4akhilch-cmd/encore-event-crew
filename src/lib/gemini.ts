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
import {
  callWithRetry,
  classifyFallbackReason,
  getGeminiConfig,
  isInvalidOutputError,
  isRetryableError,
  logAiFallback,
  remainingBudget,
  withTimeout,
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

interface SdkCallContext {
  readonly ai: GoogleGenAI;
  readonly model: string;
  readonly fallbackModel: string;
  readonly embedModel: string;
  readonly timeoutMs: number;
  readonly retryDelayMs: number;
}

/** Runs a generate call within `deadline`, falling back once to `fallbackModel` on 429/503. */
async function callGenerateWithFallback<T>(
  ctx: SdkCallContext,
  deadline: number,
  makeCall: (model: string, abortSignal: AbortSignal) => Promise<T>,
): Promise<T> {
  try {
    return await callWithRetry((signal) => makeCall(ctx.model, signal), deadline, ctx.retryDelayMs);
  } catch (error: unknown) {
    if (!isRetryableError(error) || ctx.fallbackModel === ctx.model) throw error;
    return withTimeout((signal) => makeCall(ctx.fallbackModel, signal), remainingBudget(deadline));
  }
}

/** Executes one JSON generation attempt, parsing and validating strictly with Zod. */
async function attemptJsonCall<T>(
  ctx: SdkCallContext,
  prompt: string,
  responseSchema: Schema,
  zodSchema: z.ZodType<T>,
  systemInstruction: string,
  deadline: number,
): Promise<T> {
  const response = await callGenerateWithFallback(ctx, deadline, (model, abortSignal) =>
    ctx.ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema,
        temperature: API.temperature,
        abortSignal,
      },
    }),
  );
  const rawText = response.text?.trim();
  if (!rawText) throw new SyntaxError('Empty Gemini JSON response');
  return zodSchema.parse(JSON.parse(rawText));
}

/** Runs schema-constrained JSON generation with one retry on parse/schema failure within budget. */
async function runJsonCall<T>(
  ctx: SdkCallContext,
  prompt: string,
  responseSchema: Schema,
  zodSchema: z.ZodType<T>,
  systemInstruction: string,
): Promise<T> {
  const deadline = Date.now() + ctx.timeoutMs;
  try {
    return await attemptJsonCall(
      ctx,
      prompt,
      responseSchema,
      zodSchema,
      systemInstruction,
      deadline,
    );
  } catch (error: unknown) {
    if (!isInvalidOutputError(error)) throw error;
    return attemptJsonCall(ctx, prompt, responseSchema, zodSchema, systemInstruction, deadline);
  }
}

/** Runs a Google Search grounded call and extracts text plus verified HTTPS sources. */
async function runGroundedCall(
  ctx: SdkCallContext,
  prompt: string,
  systemInstruction: string,
): Promise<GroundedSearchResult> {
  const deadline = Date.now() + ctx.timeoutMs;
  const response = await callGenerateWithFallback(ctx, deadline, (model, abortSignal) =>
    ctx.ai.models.generateContent({
      model,
      contents: prompt,
      config: { systemInstruction, tools: [{ googleSearch: {} }], abortSignal },
    }),
  );
  return { text: response.text?.trim() ?? '', sources: extractGroundingSources(response) };
}

/** Embeds a list of texts and validates that every vector is present and non-empty. */
async function runEmbedCall(ctx: SdkCallContext, texts: readonly string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const deadline = Date.now() + ctx.timeoutMs;
  const response = await callWithRetry(
    (abortSignal) =>
      ctx.ai.models.embedContent({
        model: ctx.embedModel,
        contents: [...texts],
        config: { abortSignal },
      }),
    deadline,
    ctx.retryDelayMs,
  );
  const vectors = response.embeddings?.map((item) => item.values ?? []) ?? [];
  if (vectors.length !== texts.length || vectors.some((v) => v.length === 0)) {
    throw new Error('Incomplete Gemini embedding response');
  }
  return vectors;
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
