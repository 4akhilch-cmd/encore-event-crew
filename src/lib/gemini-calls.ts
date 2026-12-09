/**
 * @module lib/gemini-calls
 * Low-level `@google/genai` SDK call runners (JSON generation with schema
 * validation + retry, Google Search grounding, and batch text embeddings).
 */
import type { GoogleGenAI, Schema } from '@google/genai';
import type { z } from 'zod';
import { API } from '../config';
import {
  callWithRetry,
  isInvalidOutputError,
  isRetryableError,
  remainingBudget,
  withTimeout,
} from './gemini-helpers';
import { extractGroundingSources, type GroundedSearchResult } from './gemini-utils';

/** Runtime SDK context shared by all Gemini call runners. */
export interface SdkCallContext {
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

/**
 * Runs schema-constrained JSON generation with one retry on parse/schema failure within budget.
 *
 * @param ctx - Configured Gemini SDK call context.
 * @param prompt - User prompt payload.
 * @param responseSchema - Gemini JSON response schema.
 * @param zodSchema - Zod schema validating the parsed model output.
 * @param systemInstruction - System instruction string.
 * @returns Validated model output matching `zodSchema`.
 */
export async function runJsonCall<T>(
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

/**
 * Runs a Google Search grounded call and extracts text plus verified HTTPS sources.
 *
 * @param ctx - Configured Gemini SDK call context.
 * @param prompt - User prompt payload.
 * @param systemInstruction - System instruction string.
 * @returns Grounded text and deduplicated HTTPS source links.
 */
export async function runGroundedCall(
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

/**
 * Embeds a list of texts and validates that every vector is present and non-empty.
 *
 * @param ctx - Configured Gemini SDK call context.
 * @param texts - Input strings to embed.
 * @returns Array of embedding vectors corresponding to `texts`.
 */
export async function runEmbedCall(
  ctx: SdkCallContext,
  texts: readonly string[],
): Promise<number[][]> {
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
