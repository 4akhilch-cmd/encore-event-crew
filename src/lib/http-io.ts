/**
 * @module lib/http-io
 * Low-level HTTP request/response primitives shared by {@link module:lib/http}:
 * request/response interfaces, security headers, JSON writer, content-type
 * guard, and byte-capped body reader.
 */
import { API } from '../config';

/** Minimal HTTP request surface compatible with Node IncomingMessage and VercelRequest. */
export interface ApiRequest {
  readonly method?: string;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly socket?: { readonly remoteAddress?: string };
  readonly body?: unknown;
  [Symbol.asyncIterator]?: () => AsyncIterator<Buffer | Uint8Array | string>;
}

/** Minimal HTTP response surface compatible with Node ServerResponse and VercelResponse. */
export interface ApiResponse {
  statusCode: number;
  setHeader(name: string, value: string): unknown;
  end(chunk?: string): unknown;
}

/** Signature of every Vercel / Vite dev API handler. */
export type ApiHandler = (req: ApiRequest, res: ApiResponse) => Promise<void>;

/** Error thrown when a request body exceeds `API.maxBodyBytes`. */
export class BodyTooLargeError extends Error {
  /** Creates a 413 body-too-large error. */
  constructor() {
    super('Request body too large');
    this.name = 'BodyTooLargeError';
  }
}

/** Security headers attached to every API response. */
export const API_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
};

/**
 * Returns true when `content-type` is absent or specifies `application/json`.
 *
 * @param headers - Request headers map.
 * @returns Whether the request content type is acceptable for JSON POST endpoints.
 */
export function hasJsonContentType(headers: ApiRequest['headers']): boolean {
  const raw = headers['content-type'];
  if (raw === undefined) return true;
  const first = Array.isArray(raw) ? (raw[0] ?? '') : raw;
  const mediaType = first.toLowerCase().split(';')[0]?.trim() ?? '';
  return mediaType === 'application/json';
}

/**
 * Writes a JSON response with security headers and no stack traces.
 *
 * @param res - Target HTTP response.
 * @param status - HTTP status code.
 * @param body - JSON-serialisable response payload.
 * @param extraHeaders - Optional additional response headers.
 */
export function sendJson(
  res: ApiResponse,
  status: number,
  body: unknown,
  extraHeaders?: Readonly<Record<string, string>>,
): void {
  res.statusCode = status;
  for (const [key, value] of Object.entries(API_SECURITY_HEADERS)) {
    res.setHeader(key, value);
  }
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      res.setHeader(key, value);
    }
  }
  res.end(JSON.stringify(body));
}

/**
 * Reads and byte-caps the request body from either a pre-parsed object or an async stream.
 *
 * @param req - Incoming HTTP request.
 * @param maxBytes - Maximum allowed UTF-8 byte length (defaults to `API.maxBodyBytes`).
 * @returns Raw UTF-8 request body string.
 */
export async function readRawBody(
  req: ApiRequest,
  maxBytes: number = API.maxBodyBytes,
): Promise<string> {
  if (req.body !== undefined && req.body !== null) {
    const raw =
      typeof req.body === 'string'
        ? req.body
        : Buffer.isBuffer(req.body)
          ? req.body.toString('utf8')
          : JSON.stringify(req.body);
    if (Buffer.byteLength(raw, 'utf8') > maxBytes) throw new BodyTooLargeError();
    return raw;
  }
  const getIterator = req[Symbol.asyncIterator];
  if (!getIterator) return '';
  const iterator = getIterator.call(req);
  const chunks: Buffer[] = [];
  let total = 0;
  for (;;) {
    const step = await iterator.next();
    if (step.done) break;
    const chunk = step.value;
    const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : Buffer.from(chunk);
    total += buf.byteLength;
    if (total > maxBytes) throw new BodyTooLargeError();
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString('utf8');
}
