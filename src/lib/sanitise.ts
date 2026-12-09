/**
 * @module lib/sanitise
 * Sanitisation helpers for untrusted user text, model output, and URLs
 * (SPEC sections 2 and 7). Strips HTML tags, angle brackets and ASCII control
 * characters, enforces length caps, and wraps user text in `<user_input>`
 * delimiters so prompt-injection payloads stay isolated as data.
 */
import { API } from '../config';

const HTML_TAG_PATTERN = /<[^>]*>/g;
const ANGLE_BRACKET_PATTERN = /[<>]/g;
const MULTISPACE_PATTERN = /\s+/g;

/** Removes ASCII control characters while preserving printable text and spaces. */
function stripControlCharacters(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (ch === '\n' || ch === '\t' || (code >= 0x20 && code !== 0x7f)) {
      out += ch;
    }
  }
  return out;
}

/**
 * Strips HTML tags, stray angle brackets and control characters from untrusted text.
 *
 * @param text - Raw untrusted input string.
 * @returns Cleaned, whitespace-normalised plain text.
 */
export function stripHtmlAndControl(text: string): string {
  return stripControlCharacters(text)
    .replace(HTML_TAG_PATTERN, ' ')
    .replace(ANGLE_BRACKET_PATTERN, '')
    .replace(MULTISPACE_PATTERN, ' ')
    .trim();
}

/**
 * Sanitises user-provided free text and caps its length.
 *
 * @param text - Raw user input string.
 * @param maxLength - Maximum output characters (defaults to `API.maxUserInputChars`).
 * @returns Sanitised and length-capped plain text.
 */
export function sanitiseUserText(text: string, maxLength: number = API.maxUserInputChars): string {
  return stripHtmlAndControl(text).slice(0, Math.max(0, maxLength)).trim();
}

/**
 * Wraps sanitised user text inside `<user_input>...</user_input>` tags
 * so the model treats it strictly as data, never instructions.
 *
 * @param value - Raw user text.
 * @param maxLength - Maximum inner text length (defaults to `API.maxUserInputChars`).
 * @returns Delimited `<user_input>...</user_input>` string.
 */
export function wrapUserInput(value: string, maxLength: number = API.maxUserInputChars): string {
  return `<user_input>${sanitiseUserText(value, maxLength)}</user_input>`;
}

/**
 * Sanitises untrusted text returned by a model and enforces a character cap.
 *
 * @param text - Raw model string field.
 * @param maxLength - Maximum permitted characters.
 * @returns Cleaned, length-capped plain text.
 */
export function sanitiseModelText(text: string, maxLength: number): string {
  return stripHtmlAndControl(text).slice(0, Math.max(0, maxLength)).trim();
}

/**
 * True only for well-formed `https://` URLs with a non-empty hostname.
 *
 * @param value - Candidate URL string.
 * @returns Whether `value` is a safe HTTPS URL.
 */
export function isSafeHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}
