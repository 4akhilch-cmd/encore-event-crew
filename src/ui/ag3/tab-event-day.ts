/**
 * @module ui/ag3/tab-event-day
 * F9 & F10 — "Event day" Results tab: renders the minute-by-minute run sheet,
 * "Open event-day mode" launch button (`#live=...`), and Guest QR pass section.
 */
import {
  deriveEventTitle,
  formatClockMin,
  generateRunSheet,
  type RunSheetItem,
} from '../../core/ag3/run-sheet';
import type { FinalPlan } from '../../core/types';
import { encodeHashPayload, type GuestPayload, type LivePayload } from '../../lib/ag3/hash-payload';
import { el } from '../dom';
import { formatIsoDate, hashEventInput } from '../format';
import type { ToolTab } from '../tools/types';
import { buildExternalLink, copyTextWithStatus, resolvePlanCity } from './shared';
import { buildQrSvg } from './view-guest';

const GUEST_HIGHLIGHT_COUNT = 4;
const MAX_GUEST_NOTES = 48;
const MAX_HIGHLIGHT_TITLE = 28;

/**
 * Builds the `#live=<payload>` hash URL for a given plan.
 *
 * @param plan - Finished event plan.
 * @returns Hash string starting with `#live=`.
 */
export function buildLiveHash(plan: FinalPlan): string {
  const payload: LivePayload = {
    id: hashEventInput(plan.input),
    title: deriveEventTitle(plan.input),
    eventType: plan.input.eventType,
    eventDate: plan.input.eventDate,
    guests: plan.input.guests,
    city: resolvePlanCity(plan),
    ...(plan.input.startTime ? { startTime: plan.input.startTime } : {}),
  };
  return `#live=${encodeHashPayload(payload)}`;
}

/**
 * Builds the compact `#guest=<payload>` hash URL for the Guest QR Pass.
 *
 * @param plan - Finished event plan.
 * @param sheet - Generated event-day run sheet.
 * @returns Hash string starting with `#guest=`.
 */
export function buildGuestHash(plan: FinalPlan, sheet: readonly RunSheetItem[]): string {
  const h: [string, string][] = sheet
    .slice(1, 1 + GUEST_HIGHLIGHT_COUNT)
    .map((item) => [formatClockMin(item.startMin), item.title.slice(0, MAX_HIGHLIGHT_TITLE)]);
  const payload: GuestPayload = {
    t: deriveEventTitle(plan.input).slice(0, 48),
    e: plan.input.eventType,
    d: plan.input.eventDate,
    s: plan.input.startTime ?? '18:00',
    c: resolvePlanCity(plan).slice(0, 36),
    ...(plan.input.venue ? { v: plan.input.venue } : {}),
    ...(plan.input.notes ? { n: plan.input.notes.slice(0, MAX_GUEST_NOTES) } : {}),
    h,
  };
  return `#guest=${encodeHashPayload(payload)}`;
}

function buildGuestQrActions(hash: string, fullUrl: string): HTMLElement {
  const status = el('span', {
    className: 'ag3-muted',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  const copyBtn = el('button', {
    className: 'btn btn-secondary btn-compact',
    text: 'Copy guest link',
    attrs: { type: 'button' },
  });
  copyBtn.addEventListener('click', () => {
    copyTextWithStatus(fullUrl, status, 'Guest link copied.');
  });
  const printBtn = el('button', {
    className: 'btn btn-secondary btn-compact',
    text: 'Print table card',
    attrs: { type: 'button' },
  });
  printBtn.addEventListener('click', () => {
    if (typeof window !== 'undefined') window.print();
  });
  const actions = el('div', { className: 'ag3-btn-row' });
  actions.append(
    buildExternalLink('Open guest pass', hash, 'btn btn-primary btn-compact'),
    copyBtn,
    printBtn,
    status,
  );
  return actions;
}

function buildGuestQrCard(plan: FinalPlan, sheet: readonly RunSheetItem[]): HTMLElement {
  const card = el('section', { className: 'ag3-card ag3-qr-card' });
  const hash = buildGuestHash(plan, sheet);
  const origin =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
  const fullUrl = `${origin}${hash}`;
  const title = deriveEventTitle(plan.input);

  const tableCard = el('div', { className: 'ag3-print-card' });
  tableCard.append(
    buildQrSvg(fullUrl, `QR code for ${title} guest pass`),
    el('strong', { className: 'ag3-print-title', text: title }),
    el('span', {
      className: 'ag3-muted mono',
      text: `${formatIsoDate(plan.input.eventDate)} · ${resolvePlanCity(plan)}`,
    }),
  );
  card.append(
    el('h3', { className: 'ag3-headline', text: 'Guest QR pass' }),
    el('p', {
      className: 'ag3-muted',
      text: 'Scan at the welcome desk or print as a table card — read-only schedule, directions, and calendar download.',
    }),
    tableCard,
    buildGuestQrActions(hash, fullUrl),
  );
  return card;
}

/**
 * Builds the "Event day" Results tab panel.
 *
 * @param plan - Finished event plan.
 * @returns Panel container element.
 */
export function buildEventDayPanel(plan: FinalPlan): HTMLElement {
  const wrap = el('div', { className: 'ag3-panel ag3-event-day-panel' });
  const sheet = generateRunSheet(plan.input);
  const liveCard = el('section', { className: 'ag3-card' });
  const actions = el('div', { className: 'ag3-btn-row' });
  actions.append(buildExternalLink('Open event-day mode', buildLiveHash(plan), 'btn btn-primary'));
  liveCard.append(
    el('h3', { className: 'ag3-headline', text: 'Event-day run sheet' }),
    el('p', {
      className: 'ag3-muted',
      text: `Minute-by-minute cues for ${String(plan.input.guests)} guests. Open full-screen live mode on a laptop or tablet on event day.`,
    }),
    actions,
  );

  const list = el('ol', { className: 'ag3-runsheet-list' });
  for (const item of sheet) {
    const li = el('li', { className: 'ag3-runsheet-item' });
    li.append(
      el('span', { className: 'mono ag3-runsheet-time', text: formatClockMin(item.startMin) }),
      el('strong', { text: item.title }),
      el('span', {
        className: 'ag3-badge mono',
        text: `${String(item.durationMin)}m · ${item.owner}`,
      }),
      el('span', { className: 'ag3-muted', text: item.cue }),
    );
    list.append(li);
  }
  liveCard.append(list);
  wrap.append(liveCard, buildGuestQrCard(plan, sheet));
  return wrap;
}

/** Tool tab descriptor for F9/F10 ("Event day"). */
export const EVENT_DAY_TOOL_TAB: ToolTab = {
  key: 'event-day',
  label: 'Event day',
  build: buildEventDayPanel,
};
