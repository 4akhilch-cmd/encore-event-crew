/**
 * @module lib/ag3/fetch-helpers
 * Shared server-side helpers for AG3 GET API routes: query extraction,
 * AbortController-timed JSON fetches, TTL Map caching, and per-IP rate limiting.
 */
import type { z } from 'zod';
import { sendJson, type ApiRequest, type ApiResponse } from '../http';
import { extractClientIp, type SlidingWindowRateLimiter } from '../ratelimit';

const MS_PER_SECOND = 1000;
const DEFAULT_MAX_CACHE_ENTRIES = 500;

/** Descriptive User-Agent sent to Open-Meteo and Nominatim upstream APIs. */
export const AG3_USER_AGENT =
  'Encore-Event-Planner/1.0 (+https://encore-event-crew.vercel.app; contact@encore-event-crew.vercel.app)';

/** Request type extending {@link ApiRequest} with optional URL and query map. */
export interface GetApiRequest extends ApiRequest {
  readonly url?: string;
  readonly query?: Readonly<Record<string, string | string[] | undefined>>;
}

/** Injectable fetch signature for server-side upstream requests. */
export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

/** Error thrown when an upstream HTTP service fails or returns invalid data. */
export class UpstreamError extends Error {
  /** Creates a typed upstream error with a user-friendly message. */
  constructor(message: string) {
    super(message);
    this.name = 'UpstreamError';
  }
}

/** Simple in-memory Map cache with TTL expiry and bounded size. */
export class TtlMapCache<T> {
  private readonly store = new Map<string, { readonly value: T; readonly expiresAt: number }>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly now: () => number;

  /** Creates a TTL-bounded Map cache. */
  constructor(
    ttlMs: number,
    options: { readonly maxEntries?: number; readonly now?: () => number } = {},
  ) {
    this.ttlMs = ttlMs;
    this.maxEntries = options.maxEntries ?? DEFAULT_MAX_CACHE_ENTRIES;
    this.now = options.now ?? (() => Date.now());
  }

  /** Returns a cached value if present and not expired, otherwise `undefined`. */
  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (this.now() >= entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  /** Stores a value with the configured TTL, evicting the oldest entry if full. */
  set(key: string, value: T): void {
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
    this.store.set(key, { value, expiresAt: this.now() + this.ttlMs });
  }
}

/**
 * Reads a single string query parameter from either `req.query` (Vercel) or
 * `req.url` (Node / Vite dev middleware).
 *
 * @param req - Incoming GET request.
 * @param key - Query parameter name.
 * @returns First string value or empty string when absent.
 */
export function readQueryParam(req: GetApiRequest, key: string): string {
  const fromMap = req.query?.[key];
  if (typeof fromMap === 'string') return fromMap;
  if (Array.isArray(fromMap)) return fromMap[0] ?? '';
  if (!req.url) return '';
  const queryStart = req.url.indexOf('?');
  if (queryStart < 0) return '';
  const params = new URLSearchParams(req.url.slice(queryStart + 1));
  return params.get(key) ?? '';
}

/**
 * Enforces GET method and per-IP rate limiting, writing 405/429 when rejected.
 *
 * @param req - Incoming request.
 * @param res - Target response.
 * @param limiter - Per-IP sliding window limiter.
 * @returns `true` when the request may proceed.
 */
export function guardGetRequest(
  req: ApiRequest,
  res: ApiResponse,
  limiter: SlidingWindowRateLimiter,
): boolean {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed.' }, { Allow: 'GET' });
    return false;
  }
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

/**
 * Fetches JSON from an upstream URL with an AbortController timeout, descriptive
 * User-Agent header, and Zod schema validation.
 *
 * @param options - URL, schema, timeout, fetch implementation, and error message.
 * @returns Parsed and validated upstream response.
 */
export async function fetchValidatedJson<T>(options: {
  readonly url: string;
  readonly schema: z.ZodType<T>;
  readonly timeoutMs: number;
  readonly fetchFn: FetchFn;
  readonly errorMessage: string;
}): Promise<T> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => {
    controller.abort();
  }, options.timeoutMs);
  try {
    const response = await options.fetchFn(options.url, {
      method: 'GET',
      headers: { 'User-Agent': AG3_USER_AGENT, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new UpstreamError(options.errorMessage);
    const data: unknown = await response.json();
    const parsed = options.schema.safeParse(data);
    if (!parsed.success) throw new UpstreamError(options.errorMessage);
    return parsed.data;
  } catch (error: unknown) {
    if (error instanceof UpstreamError) throw error;
    throw new UpstreamError(options.errorMessage);
  } finally {
    globalThis.clearTimeout(timer);
  }
}
