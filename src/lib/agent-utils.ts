/**
 * @module lib/agent-utils
 * Shared server-side helpers and endpoint factory for the three agent API
 * routes (`/api/mastermind`, `/api/workhorse`, `/api/critic`).
 */
import type { z } from 'zod';
import { EVENT } from '../config';
import { addDays, clampDate } from '../core/dates';
import type { EventInput } from '../core/types';
import type { TtlLruCache } from './cache';
import { createGeminiClient, type GeminiClient } from './gemini';
import { createPostHandler, type ApiHandler, type SourcedResponse } from './http';
import type { SlidingWindowRateLimiter } from './ratelimit';

const ISO_DATE_LENGTH = 10;

/** Injectable dependencies shared by all three agent endpoints. */
export interface AgentHandlerDeps<TRes> {
  readonly getClient?: () => GeminiClient | null;
  readonly cache?: TtlLruCache<TRes>;
  readonly rateLimiter?: SlidingWindowRateLimiter;
  readonly now?: () => Date;
}

/** Configuration for {@link createAgentEndpoint}. */
export interface AgentEndpointSpec<
  TReq extends { readonly input: EventInput },
  TRes extends SourcedResponse,
> {
  readonly namespace: string;
  readonly schema: z.ZodType<TReq>;
  readonly execute: (
    req: TReq,
    clampedInput: EventInput,
    client: GeminiClient | null,
  ) => Promise<TRes>;
}

/**
 * Clamps client-supplied `today` to within `±EVENT.todayClampDays` of the
 * server's UTC date and ensures `eventDate` never precedes the clamped `today`.
 *
 * @param input - Validated event input from the client.
 * @param now - Server clock timestamp (defaults to `new Date()`).
 * @returns Event input with server-clamped `today` and `eventDate`.
 */
export function clampEventInputToday(input: EventInput, now: Date = new Date()): EventInput {
  const serverToday = now.toISOString().slice(0, ISO_DATE_LENGTH);
  const minToday = addDays(serverToday, -EVENT.todayClampDays);
  const maxToday = addDays(serverToday, EVENT.todayClampDays);
  const today = clampDate(input.today, minToday, maxToday);
  const eventDate = input.eventDate < today ? today : input.eventDate;
  return { ...input, today, eventDate };
}

/**
 * Builds a POST handler for an agent endpoint with shared Gemini client lookup,
 * server-side `today` clamping, Zod validation, rate limiting, and caching.
 *
 * @param spec - Endpoint namespace, request schema, and execution function.
 * @param deps - Optional dependency overrides for tests.
 * @returns Configured {@link ApiHandler}.
 */
export function createAgentEndpoint<
  TReq extends { readonly input: EventInput },
  TRes extends SourcedResponse,
>(spec: AgentEndpointSpec<TReq, TRes>, deps: AgentHandlerDeps<TRes> = {}): ApiHandler {
  const getClient = deps.getClient ?? (() => createGeminiClient());
  const now = deps.now ?? (() => new Date());
  return createPostHandler<TReq, TRes>({
    namespace: spec.namespace,
    schema: spec.schema,
    ...(deps.cache ? { cache: deps.cache } : {}),
    ...(deps.rateLimiter ? { rateLimiter: deps.rateLimiter } : {}),
    handler: (req) => spec.execute(req, clampEventInputToday(req.input, now()), getClient()),
  });
}
