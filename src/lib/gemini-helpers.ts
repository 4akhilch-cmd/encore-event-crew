/**
 * @module lib/gemini-helpers
 * Environment config, error classification, and timeout/retry control shared
 * by {@link module:lib/gemini}.
 */
import { ZodError } from 'zod';
import { API } from '../config';

/** Resolved Gemini environment configuration (never exposes the raw key externally). */
export interface GeminiEnvConfig {
  readonly apiKey: string | null;
  readonly model: string;
  readonly fallbackModel: string;
  readonly embedModel: string;
  readonly aiConfigured: boolean;
}

/** Safe, non-sensitive fallback reason emitted in structured server logs. */
export type FallbackReason =
  'no_key' | 'timeout' | `http_${number}` | 'parse' | 'schema' | 'unknown';

const HTTP_STATUS_MIN = 100;
const HTTP_STATUS_MAX = 599;

/**
 * Reads Gemini settings from environment variables with spec defaults.
 *
 * @param env - Environment variable map (defaults to `process.env`).
 * @returns Resolved Gemini configuration without exposing raw keys in logs.
 */
export function getGeminiConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
): GeminiEnvConfig {
  const apiKey = env['GEMINI_API_KEY']?.trim() ?? '';
  const rawModel = env['GEMINI_MODEL']?.trim() ?? '';
  const rawFallback = env['GEMINI_FALLBACK_MODEL']?.trim() ?? '';
  const rawEmbed = env['GEMINI_EMBED_MODEL']?.trim() ?? '';
  return {
    apiKey: apiKey.length > 0 ? apiKey : null,
    model: rawModel.length > 0 ? rawModel : API.defaultModel,
    fallbackModel: rawFallback.length > 0 ? rawFallback : API.defaultFallbackModel,
    embedModel: rawEmbed.length > 0 ? rawEmbed : API.defaultEmbedModel,
    aiConfigured: apiKey.length > 0,
  };
}

/**
 * Classifies an AI failure into a safe, non-sensitive fallback reason tag.
 *
 * @param error - Unknown error thrown during a Gemini call.
 * @returns Structured fallback reason string.
 */
export function classifyFallbackReason(error: unknown): FallbackReason {
  if (error instanceof ZodError) return 'schema';
  if (error instanceof SyntaxError) return 'parse';
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const status = error.status;
    if (
      typeof status === 'number' &&
      Number.isInteger(status) &&
      status >= HTTP_STATUS_MIN &&
      status <= HTTP_STATUS_MAX
    ) {
      return `http_${String(status)}` as `http_${number}`;
    }
  }
  if (error instanceof Error && /timed out/i.test(error.message)) return 'timeout';
  return 'unknown';
}

/**
 * Emits one structured JSON warning on every fallback (never logs secrets, prompts or output).
 *
 * @param endpoint - Logical endpoint name (e.g. `'mastermind'`).
 * @param reason - Classified fallback reason.
 */
export function logAiFallback(endpoint: string, reason: FallbackReason): void {
  console.warn(JSON.stringify({ event: 'ai_fallback', endpoint, reason }));
}

/**
 * True when an error carries a retryable overload status (429 or 503 UNAVAILABLE).
 *
 * @param error - Unknown error thrown by the SDK.
 * @returns Whether the request should be retried once.
 */
export function isRetryableError(error: unknown): boolean {
  const retryable: readonly number[] = API.retryableStatuses;
  if (typeof error === 'object' && error !== null && 'status' in error) {
    if (typeof error.status === 'number' && retryable.includes(error.status)) return true;
  }
  return error instanceof Error && /\b(429|503|UNAVAILABLE)\b/i.test(error.message);
}

/**
 * True when model output failed JSON parsing or Zod schema validation.
 *
 * @param error - Unknown error thrown during output parsing.
 * @returns Whether the failure was a JSON parse or Zod schema error.
 */
export function isInvalidOutputError(error: unknown): boolean {
  return error instanceof SyntaxError || error instanceof ZodError;
}

/** Waits `ms` milliseconds. */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Returns remaining milliseconds before `deadline`, throwing on expiry.
 *
 * @param deadline - Epoch timestamp in milliseconds.
 * @returns Positive remaining milliseconds.
 */
export function remainingBudget(deadline: number): number {
  const left = deadline - Date.now();
  if (left <= 0) throw new Error('Gemini request timed out');
  return left;
}

/**
 * Runs an async SDK call with an AbortController and a hard timeout race.
 *
 * @param operation - Async operation accepting an `AbortSignal`.
 * @param timeoutMs - Maximum milliseconds allowed before aborting.
 * @returns Resolved operation value.
 */
export async function withTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('Gemini request timed out'));
    }, timeoutMs);
  });
  try {
    return await Promise.race([operation(controller.signal), timeoutPromise]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * Runs `operation` within `deadline` with at most one retry on 429/503 responses.
 *
 * @param operation - Async operation accepting an `AbortSignal`.
 * @param deadline - Epoch timestamp deadline in milliseconds.
 * @param retryDelayMs - Delay before retrying a 429/503 failure.
 * @returns Resolved operation value.
 */
export async function callWithRetry<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  deadline: number,
  retryDelayMs: number,
): Promise<T> {
  try {
    return await withTimeout(operation, remainingBudget(deadline));
  } catch (error: unknown) {
    if (!isRetryableError(error)) throw error;
    const waitMs = Math.min(retryDelayMs, Math.max(0, deadline - Date.now()));
    if (waitMs > 0) await delay(waitMs);
    return withTimeout(operation, remainingBudget(deadline));
  }
}
