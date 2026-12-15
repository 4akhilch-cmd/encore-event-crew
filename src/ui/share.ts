/**
 * @module ui/share
 * Pure base64url encoding and strict validation for shareable `#plan=...` URL
 * hashes so shared links safely hydrate and re-run an event plan.
 */
import type { EventInput } from '../core/types';
import { UI } from './constants';
import { validateEventForm } from './form-validate';

const BASE64_PAD_MOD = 4;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toBase64Url(json: string): string {
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string | null {
  try {
    const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (BASE64_PAD_MOD - (base64.length % BASE64_PAD_MOD)) % BASE64_PAD_MOD;
    const binary = atob(base64 + '='.repeat(padLen));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Encodes an `EventInput` into a `#plan=<base64url>` URL hash fragment.
 * @param input Validated event input to share.
 * @returns Hash string starting with `#plan=`.
 */
export function encodePlanHash(input: EventInput): string {
  const payload = {
    eventType: input.eventType,
    eventDate: input.eventDate,
    budget: input.budget,
    guests: input.guests,
    ...(input.notes ? { notes: input.notes } : {}),
    ...(input.city ? { city: input.city } : {}),
    ...(input.venue ? { venue: input.venue } : {}),
    ...(input.startTime ? { startTime: input.startTime } : {}),
  };
  return `${UI.shareHashPrefix}${toBase64Url(JSON.stringify(payload))}`;
}

/**
 * Decodes and validates a `#plan=<base64url>` hash fragment using `EVENT` limits.
 * @param hash URL hash string (e.g. `window.location.hash`).
 * @param today Current local ISO date (`YYYY-MM-DD`).
 * @returns Validated `EventInput`, or `null` if missing, malformed, or out of bounds.
 */
export function decodePlanHash(hash: string, today: string): EventInput | null {
  if (!hash.startsWith(UI.shareHashPrefix)) return null;
  const decoded = fromBase64Url(hash.slice(UI.shareHashPrefix.length));
  if (!decoded) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(decoded);
  } catch {
    return null;
  }
  if (!isPlainRecord(parsed)) return null;
  const { input } = validateEventForm(
    {
      eventType: typeof parsed['eventType'] === 'string' ? parsed['eventType'] : '',
      eventDate: typeof parsed['eventDate'] === 'string' ? parsed['eventDate'] : '',
      budget: typeof parsed['budget'] === 'number' ? String(parsed['budget']) : '',
      guests: typeof parsed['guests'] === 'number' ? String(parsed['guests']) : '',
      notes: typeof parsed['notes'] === 'string' ? parsed['notes'] : '',
      city: typeof parsed['city'] === 'string' ? parsed['city'] : '',
      venue: typeof parsed['venue'] === 'string' ? parsed['venue'] : '',
      startTime: typeof parsed['startTime'] === 'string' ? parsed['startTime'] : '',
    },
    today,
  );
  return input;
}
