/**
 * @module lib/http
 * Shared HTTP endpoint factories for Vercel serverless functions and local
 * Vite dev middleware (SPEC sections 5 and 7): method guards (405), content-type
 * guard (415), 16 KB body cap (413), JSON & strict Zod validation (400),
 * per-IP rate limiting (429), TTL+LRU caching, security headers, and stack-free 500.
 */
import type { z } from 'zod';
import { API } from '../config';
import { hashCacheKey, TtlLruCache } from './cache';
import {
  API_SECURITY_HEADERS,
  BodyTooLargeError,
  hasJsonContentType,
  readRawBody,
  sendJson,
  type ApiHandler,
  type ApiRequest,
  type ApiResponse,
} from './http-io';
import { extractClientIp, SlidingWindowRateLimiter } from './ratelimit';
import type { ResponseSource } from './schemas';

export {
  API_SECURITY_HEADERS,
  BodyTooLargeError,
  hasJsonContentType,
  readRawBody,
  sendJson,
  type ApiHandler,
  type ApiRequest,
  type ApiResponse,
};

const MS_PER_SECOND = 1000;

/** Every AI-backed endpoint payload must identify its source. */
export interface SourcedResponse {
  readonly source: ResponseSource;
}

/** Options for {@link createPostHandler}. */
export interface PostHandlerOptions<TReq, TRes extends SourcedResponse> {
  readonly namespace: string;
  readonly schema: z.ZodType<TReq>;
  readonly handler: (input: TReq) => Promise<TRes>;
  readonly cache?: TtlLruCache<TRes>;
  readonly rateLimiter?: SlidingWindowRateLimiter;
  readonly maxBodyBytes?: number;
}

/** Options for {@link createGetHandler}. */
export interface GetHandlerOptions<TRes> {
  readonly handler: () => TRes | Promise<TRes>;
  readonly rateLimiter?: SlidingWindowRateLimiter;
}

/** Checks per-IP rate limit and responds 429 if exceeded; returns true when allowed. */
function enforceRateLimit(
  req: ApiRequest,
  res: ApiResponse,
  limiter: SlidingWindowRateLimiter,
): boolean {
  const ip = extractClientIp(req.headers, req.socket?.remoteAddress);
  const verdict = limiter.check(ip);
  if (verdict.allowed) return true;
  const retryAfter = String(Math.max(1, Math.ceil(verdict.resetMs / MS_PER_SECOND)));
  sendJson(
    res,
    429,
    { error: 'Too many requests. Please wait a minute and try again.' },
    { 'Retry-After': retryAfter },
  );
  return false;
}

/** Parses and validates a POST JSON body, writing 413/400 on failure. */
async function parseValidatedBody<TReq>(
  req: ApiRequest,
  res: ApiResponse,
  schema: z.ZodType<TReq>,
  maxBodyBytes: number,
): Promise<TReq | null> {
  let raw: string;
  try {
    raw = await readRawBody(req, maxBodyBytes);
  } catch (error: unknown) {
    if (error instanceof BodyTooLargeError) {
      sendJson(res, 413, { error: 'Request body exceeds 16 KB limit.' });
      return null;
    }
    throw error;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON body.' });
    return null;
  }
  const checked = schema.safeParse(parsed);
  if (!checked.success) {
    sendJson(res, 400, { error: 'Invalid request payload.' });
    return null;
  }
  return checked.data;
}

/**
 * Wraps a typed POST endpoint with method guard, content-type guard, rate limit,
 * Zod validation, TTL+LRU caching, and safe 500 handling.
 *
 * @param options - Endpoint schema, handler, cache, and rate-limiter options.
 * @returns Vercel / Vite-compatible {@link ApiHandler}.
 */
export function createPostHandler<TReq, TRes extends SourcedResponse>(
  options: PostHandlerOptions<TReq, TRes>,
): ApiHandler {
  const limiter = options.rateLimiter ?? new SlidingWindowRateLimiter();
  const cache = options.cache ?? new TtlLruCache<TRes>();
  const maxBodyBytes = options.maxBodyBytes ?? API.maxBodyBytes;

  return async (req: ApiRequest, res: ApiResponse): Promise<void> => {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method not allowed.' }, { Allow: 'POST' });
      return;
    }
    if (!hasJsonContentType(req.headers)) {
      sendJson(res, 415, { error: 'Unsupported media type. Use application/json.' });
      return;
    }
    if (!enforceRateLimit(req, res, limiter)) return;
    try {
      const validated = await parseValidatedBody(req, res, options.schema, maxBodyBytes);
      if (validated === null) return;
      const cacheKey = hashCacheKey(options.namespace, validated);
      const cached = cache.get(cacheKey);
      if (cached !== undefined) {
        sendJson(res, 200, cached);
        return;
      }
      const result = await options.handler(validated);
      if (result.source === 'ai') cache.set(cacheKey, result);
      sendJson(res, 200, result);
    } catch {
      sendJson(res, 500, { error: 'Internal server error.' });
    }
  };
}

/**
 * Wraps a GET endpoint with method guard, rate limit, and safe 500 handling.
 *
 * @param options - Endpoint handler and optional rate limiter.
 * @returns Vercel / Vite-compatible {@link ApiHandler}.
 */
export function createGetHandler<TRes>(options: GetHandlerOptions<TRes>): ApiHandler {
  const limiter = options.rateLimiter ?? new SlidingWindowRateLimiter();
  return async (req: ApiRequest, res: ApiResponse): Promise<void> => {
    if (req.method !== 'GET') {
      sendJson(res, 405, { error: 'Method not allowed.' }, { Allow: 'GET' });
      return;
    }
    if (!enforceRateLimit(req, res, limiter)) return;
    try {
      sendJson(res, 200, await options.handler());
    } catch {
      sendJson(res, 500, { error: 'Internal server error.' });
    }
  };
}
