/**
 * @module ui/ag3/shared
 * Shared DOM, clipboard, WhatsApp URL, city resolution, and localStorage
 * helpers reused across all AG3 tabs and full-page views.
 */
import type { FinalPlan } from '../../core/types';
import { clear, el } from '../dom';
import { hashEventInput } from '../format';
import { buildArchIconBadge, type UtsavIconName } from './icons';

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
 * Sets `document.title` safely in both browser and Node unit-test environments.
 *
 * @param title - Page title string.
 */
export function setViewTitle(title: string): void {
  if (typeof document !== 'undefined') {
    document.title = title;
  }
}

/**
 * Creates a `"Copy link"` button + polite status span for shareable full-page views.
 *
 * @param label - Button label (default `"Copy link"`).
 * @returns Container with button and live status feedback.
 */
export function buildCopyCurrentLink(label = 'Copy link'): HTMLElement {
  const wrap = el('span', { className: 'ag3-btn-row' });
  const status = el('span', {
    className: 'ag3-muted',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  const btn = el('button', {
    className: 'btn btn-secondary btn-compact',
    text: label,
    attrs: { type: 'button' },
  });
  btn.addEventListener('click', () => {
    const href = typeof window !== 'undefined' ? window.location.href : '';
    copyTextWithStatus(href, status, 'Link copied.');
  });
  wrap.append(btn, status);
  return wrap;
}

/**
 * Renders a friendly error page when a shareable `#live=`, `#guest=`, or `#crew=`
 * link has an invalid or truncated payload, with a back link to the planner.
 *
 * @param root - App root container.
 * @param viewLabel - Human-readable name of the view (e.g. `"Guest pass"`).
 */
export function renderInvalidViewError(root: HTMLElement, viewLabel: string): void {
  setViewTitle(`Invalid ${viewLabel} link — Encore`);
  const page = el('main', { className: 'ag3-guest-page' });
  const card = el('article', {
    className: 'ag3-card ag3-guest-card ag3-error-card',
    attrs: { role: 'alert' },
  });
  card.append(
    el('span', { className: 'ag3-stamp', text: 'LINK ERROR' }),
    el('h1', {
      className: 'ag3-headline',
      text: `This ${viewLabel} link is invalid or incomplete`,
    }),
    el('p', {
      className: 'ag3-muted',
      text: 'The shareable link may have been cut off when copied. Ask the host to send a fresh link, or open the Encore planner.',
    }),
    el('a', {
      className: 'btn btn-primary btn-compact',
      text: '← Back to planner',
      attrs: { href: '/' },
    }),
  );
  page.append(card);
  clear(root);
  root.append(page);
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

/**
 * Builds a Mela tool-tab header with an arch-framed icon and subtle colour-coded
 * section wall tint.
 *
 * @param options - Title, subtitle, icon key, and wall accent key.
 * @returns Styled header element.
 */
export function buildMelaTabHeader(options: {
  readonly title: string;
  readonly subtitle: string;
  readonly icon: UtsavIconName;
  readonly accent: 'peacock' | 'sindoor' | 'marigold' | 'rani' | 'mehendi';
  readonly stepEyebrow?: string;
}): HTMLElement {
  const header = el('header', {
    className: `mela-tab-header mela-wall-${options.accent}`,
  });
  const textWrap = el('div', { className: 'mela-tab-header-text' });
  if (options.stepEyebrow) {
    textWrap.append(el('p', { className: 'editorial-step-eyebrow', text: options.stepEyebrow }));
  }
  textWrap.append(
    el('h3', { className: 'mela-tab-title', text: options.title }),
    el('p', { className: 'ag3-muted', text: options.subtitle }),
  );
  header.append(buildArchIconBadge(options.icon, `mela-arch-${options.accent}`), textWrap);
  return header;
}
