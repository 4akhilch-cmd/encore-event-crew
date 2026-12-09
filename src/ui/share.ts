/**
 * @module ui/share
 * Pure base64url encoding and strict validation for shareable `#plan=...` URL
 * hashes so shared links safely hydrate and re-run an event plan.
 */
import type { EventInput } from '../core/types';
import { UI } from './constants';
import { validateEventForm } from './form-validate';

const BASE64_PAD_MOD = 4;

interface SharePayload {
  readonly eventType?: unknown;
  readonly eventDate?: unknown;
  readonly budget?: unknown;
  readonly guests?: unknown;
  readonly notes?: unknown;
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
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const raw = parsed as SharePayload;
  const { input } = validateEventForm(
    {
      eventType: typeof raw.eventType === 'string' ? raw.eventType : '',
      eventDate: typeof raw.eventDate === 'string' ? raw.eventDate : '',
      budget: typeof raw.budget === 'number' ? String(raw.budget) : '',
      guests: typeof raw.guests === 'number' ? String(raw.guests) : '',
      notes: typeof raw.notes === 'string' ? raw.notes : '',
    },
    today,
  );
  return input;
}
