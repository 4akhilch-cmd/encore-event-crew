/**
 * @module ui/ag3/shared
 * Shared DOM, clipboard, WhatsApp URL, city resolution, and localStorage
 * helpers reused across all AG3 tabs and full-page views.
 */
import type { FinalPlan } from '../../core/types';
import { el } from '../dom';
import { hashEventInput } from '../format';

/** Default Indian city when `plan.input.city` is absent. */
export const DEFAULT_CITY = 'Hyderabad';

/**
 * Resolves the event city from the plan, defaulting to {@link DEFAULT_CITY}.
 *
 * @param plan - Finished event plan.
 * @returns Non-empty city name.
 */
export function resolvePlanCity(plan: FinalPlan): string {
  const trimmed = plan.input.city?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : DEFAULT_CITY;
}

/**
 * Returns a stable per-plan localStorage key with the given AG3 namespace.
 *
 * @param namespace - Feature namespace (e.g. `quotes`, `guests`, `live`).
 * @param plan - Finished event plan.
 * @returns Namespaced localStorage key.
 */
export function planStorageKey(namespace: string, plan: FinalPlan): string {
  return `encore:ag3:${namespace}:${hashEventInput(plan.input)}`;
}

/**
 * Builds an encoded WhatsApp share link (`https://wa.me/?text=...`).
 *
 * @param text - Plain message text.
 * @returns Safe WhatsApp deep link.
 */
export function buildWhatsAppUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/**
 * Creates a safe external anchor with `target="_blank"` and `rel="noopener noreferrer"`.
 *
 * @param label - Visible link text.
 * @param href - Destination URL.
 * @param className - CSS class list.
 * @returns Configured anchor element.
 */
export function buildExternalLink(
  label: string,
  href: string,
  className: string,
): HTMLAnchorElement {
  return el('a', {
    className,
    text: label,
    attrs: { href, target: '_blank', rel: 'noopener noreferrer' },
  });
}

/**
 * Copies text to the clipboard using `navigator.clipboard.writeText` with a
 * graceful status callback when clipboard access is unavailable.
 *
 * @param text - Text to copy.
 * @param statusNode - Live status element to update with feedback.
 * @param okLabel - Confirmation message on success.
 */
export function copyTextWithStatus(
  text: string,
  statusNode: HTMLElement,
  okLabel = 'Copied to clipboard.',
): void {
  const clip = navigator.clipboard as Clipboard | undefined;
  if (!clip) {
    statusNode.textContent = 'Clipboard unavailable — select text to copy manually.';
    return;
  }
  void clip
    .writeText(text)
    .then(() => {
      statusNode.textContent = okLabel;
    })
    .catch(() => {
      statusNode.textContent = 'Clipboard blocked — select text to copy manually.';
    });
}

/**
 * Safely reads and JSON-parses a value from `localStorage`.
 *
 * @param key - Storage key.
 * @param fallback - Value returned when missing, invalid, or storage is blocked.
 * @returns Parsed value or fallback.
 */
export function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = globalThis.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Safely writes a JSON-serialised value to `localStorage`.
 *
 * @param key - Storage key.
 * @param value - JSON-serialisable payload.
 */
export function writeLocalJson(key: string, value: unknown): void {
  try {
    globalThis.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

/**
 * Builds a Copy + WhatsApp action row with an accessible polite status span.
 *
 * @param options - Message text, button labels, and confirmation text.
 * @returns Action row container element.
 */
export function buildMessageActions(options: {
  readonly text: string;
  readonly copyLabel: string;
  readonly whatsappLabel: string;
  readonly copiedMessage: string;
}): HTMLElement {
  const actions = el('div', { className: 'ag3-btn-row' });
  const status = el('span', {
    className: 'ag3-muted',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  const copyBtn = el('button', {
    className: 'btn btn-secondary btn-compact',
    text: options.copyLabel,
    attrs: { type: 'button' },
  });
  copyBtn.addEventListener('click', () => {
    copyTextWithStatus(options.text, status, options.copiedMessage);
  });
  const waLink = buildExternalLink(
    options.whatsappLabel,
    buildWhatsAppUrl(options.text),
    'btn btn-primary btn-compact',
  );
  actions.append(copyBtn, waLink, status);
  return actions;
}

/**
 * Creates a labelled city bar with input and action button for tabs that fetch
 * city-scoped data when `plan.input.city` may be empty or editable.
 *
 * @param options - Input id, initial city, button label, and submit callback.
 * @returns Form element with accessible label, input, and submit button.
 */
export function buildCityForm(options: {
  readonly id: string;
  readonly initialCity: string;
  readonly buttonLabel: string;
  readonly onSubmit: (city: string) => void;
}): HTMLFormElement {
  const form = el('form', { className: 'ag3-city-bar' });
  const label = el('label', {
    className: 'ag3-label',
    text: 'City',
    attrs: { for: options.id },
  });
  const input = el('input', {
    className: 'ag3-input',
    id: options.id,
    attrs: {
      type: 'text',
      value: options.initialCity,
      placeholder: DEFAULT_CITY,
      maxlength: '60',
      autocomplete: 'address-level2',
    },
  });
  const submit = el('button', {
    className: 'btn btn-secondary btn-compact',
    text: options.buttonLabel,
    attrs: { type: 'submit' },
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const city = input.value.trim() || DEFAULT_CITY;
    input.value = city;
    options.onSubmit(city);
  });
  form.append(label, input, submit);
  return form;
}
