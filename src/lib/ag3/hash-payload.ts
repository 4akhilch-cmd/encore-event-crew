/**
 * @module lib/ag3/hash-payload
 * Compact base64url JSON encoding and Zod-validated decoding for AG3 full-page
 * hash views (`#live=<payload>` and `#guest=<payload>`), with max-length guard.
 */
import { z } from 'zod';
import { isIsoDate } from '../../core/dates';
import type { EventType, VenueType } from '../../core/types';

/** Maximum allowed encoded payload length to guard against oversized URLs. */
export const MAX_HASH_PAYLOAD_LEN = 4096;

const EVENT_TYPES: readonly [EventType, ...EventType[]] = [
  'wedding',
  'birthday',
  'conference',
  'corporate',
  'party',
  'meetup',
  'other',
];

const VENUE_TYPES: readonly [VenueType, ...VenueType[]] = ['indoor', 'outdoor'];
const CREW_ROLES = ['host', 'caterer', 'dj', 'volunteer'] as const;

/** Validates and normalizes an Indian 10-digit mobile number to `91XXXXXXXXXX`. */
export function normalizeIndianMobile(raw: string): string | null {
  const digits = raw.replace(/[\s\-()+]/g, '');
  const trimmed =
    digits.length === 12 && digits.startsWith('91')
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith('0')
        ? digits.slice(1)
        : digits;
  return /^[6-9]\d{9}$/.test(trimmed) ? `91${trimmed}` : null;
}

/** Zod schema for `#live=<payload>` event-day mode data. */
export const LivePayloadSchema = z.object({
  id: z.string().min(1).max(32),
  title: z.string().min(1).max(80),
  eventType: z.enum(EVENT_TYPES),
  eventDate: z.string().refine(isIsoDate, 'Invalid date'),
  guests: z.number().int().min(1).max(10000),
  city: z.string().max(60).optional(),
  startTime: z.string().max(10).optional(),
});

/** Validated payload for `#live=<payload>`. */
export type LivePayload = z.infer<typeof LivePayloadSchema>;

/** Zod schema for `#crew=<payload>` role-filtered volunteer view. */
export const CrewPayloadSchema = LivePayloadSchema.extend({
  role: z.enum(CREW_ROLES),
});

/** Validated payload for `#crew=<payload>`. */
export type CrewPayload = z.infer<typeof CrewPayloadSchema>;

/** Compact Zod schema for `#guest=<payload>` guest QR pass data. */
export const GuestPayloadSchema = z.object({
  t: z.string().min(1).max(60),
  e: z.enum(EVENT_TYPES),
  d: z.string().refine(isIsoDate, 'Invalid date'),
  s: z.string().max(8),
  c: z.string().min(1).max(40),
  v: z.enum(VENUE_TYPES).optional(),
  n: z.string().max(60).optional(),
  p: z
    .string()
    .regex(/^91[6-9]\d{9}$/)
    .optional(),
  h: z.array(z.tuple([z.string().min(1).max(12), z.string().min(1).max(36)])).max(5),
});

/** Validated payload for `#guest=<payload>`. */
export type GuestPayload = z.infer<typeof GuestPayloadSchema>;

function bytesToBase64Url(bytes: Uint8Array): string {
  const chars: string[] = [];
  for (const b of bytes) {
    chars.push(String.fromCharCode(b));
  }
  return btoa(chars.join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function base64UrlToBytes(token: string): Uint8Array | null {
  if (token.length === 0 || token.length > MAX_HASH_PAYLOAD_LEN) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null;
  try {
    const standard = token.replaceAll('-', '+').replaceAll('_', '/');
    const pad = (4 - (standard.length % 4)) % 4;
    const raw = atob(standard + '='.repeat(pad));
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) {
      out[i] = raw.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * Encodes a JSON-serialisable object as a compact base64url string.
 *
 * @param data - Payload object.
 * @returns URL-safe base64url token.
 */
export function encodeHashPayload(data: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return bytesToBase64Url(bytes);
}

/**
 * Decodes and Zod-validates a base64url payload string.
 *
 * @param token - Raw payload token after `#prefix=`.
 * @param schema - Zod schema to validate against.
 * @returns Validated payload or `null` when invalid or oversized.
 */
export function decodeHashPayload<T>(token: string, schema: z.ZodType<T>): T | null {
  const bytes = base64UrlToBytes(token);
  if (!bytes) return null;
  try {
    const text = new TextDecoder().decode(bytes);
    const parsed: unknown = JSON.parse(text);
    const result = schema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
