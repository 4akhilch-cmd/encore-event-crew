/**
 * @module ui/ag3/tab-event-day
 * F9 / F10 / R2 — "Event day" Results tab: minute-by-minute run sheet,
 * "Open event-day mode" (`#live=`), role-filtered crew links (`#crew=`),
 * and Guest QR pass with optional Indian mobile WhatsApp RSVP number (`#guest=`).
 */
import {
  deriveEventTitle,
  formatClockMin,
  generateRunSheet,
  type RunSheetItem,
  type RunSheetOwner,
} from '../../core/ag3/run-sheet';
import type { FinalPlan } from '../../core/types';
import {
  encodeHashPayload,
  normalizeIndianMobile,
  type CrewPayload,
  type GuestPayload,
  type LivePayload,
} from '../../lib/ag3/hash-payload';
import { clear, el } from '../dom';
import { formatIsoDate, hashEventInput } from '../format';
import type { ToolTab } from '../tools/types';
import {
  buildExternalLink,
  buildMelaTabHeader,
  copyTextWithStatus,
  resolvePlanCity,
} from './shared';
import { buildQrSvg } from './view-guest';

const GUEST_HIGHLIGHT_COUNT = 4;
const MAX_GUEST_NOTES = 48;
const MAX_HIGHLIGHT_TITLE = 28;
const CREW_ROLES: readonly RunSheetOwner[] = ['host', 'caterer', 'dj', 'volunteer'];

function baseLivePayload(plan: FinalPlan): LivePayload {
  return {
    id: hashEventInput(plan.input),
    title: deriveEventTitle(plan.input),
    eventType: plan.input.eventType,
    eventDate: plan.input.eventDate,
    guests: plan.input.guests,
    city: resolvePlanCity(plan),
    ...(plan.input.startTime ? { startTime: plan.input.startTime } : {}),
  };
}

/**
 * Builds the `#live=<payload>` hash URL for a given plan.
 *
 * @param plan - Finished event plan.
 * @returns Hash string starting with `#live=`.
 */
export function buildLiveHash(plan: FinalPlan): string {
  return `#live=${encodeHashPayload(baseLivePayload(plan))}`;
}

/**
 * Builds a role-filtered `#crew=<payload>` hash URL for volunteers/vendors.
 *
 * @param plan - Finished event plan.
 * @param role - Owner role (`host`, `caterer`, `dj`, or `volunteer`).
 * @returns Hash string starting with `#crew=`.
 */
export function buildCrewHash(plan: FinalPlan, role: RunSheetOwner): string {
  const payload: CrewPayload = { ...baseLivePayload(plan), role };
  return `#crew=${encodeHashPayload(payload)}`;
}

/**
 * Builds the compact `#guest=<payload>` hash URL for the Guest QR Pass.
 *
 * @param plan - Finished event plan.
 * @param sheet - Generated event-day run sheet.
 * @param hostPhone - Optional normalized Indian mobile (`91XXXXXXXXXX`).
 * @returns Hash string starting with `#guest=`.
 */
export function buildGuestHash(
  plan: FinalPlan,
  sheet: readonly RunSheetItem[],
  hostPhone?: string,
): string {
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
    ...(hostPhone ? { p: hostPhone } : {}),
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

function renderQrBody(
  host: HTMLElement,
  plan: FinalPlan,
  sheet: readonly RunSheetItem[],
  hostPhone?: string,
): void {
  clear(host);
  const hash = buildGuestHash(plan, sheet, hostPhone);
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
  host.append(tableCard, buildGuestQrActions(hash, fullUrl));
}

function buildHostPhoneRow(onValidPhone: (phone: string | undefined) => void): HTMLElement {
  const phoneRow = el('div', { className: 'ag3-city-bar' });
  const phoneIn = el('input', {
    className: 'ag3-input mono',
    id: 'ag3-host-phone',
    attrs: { type: 'tel', placeholder: '9876543210 (optional)', maxlength: '16' },
  });
  const phoneHint = el('span', { className: 'ag3-muted' });
  phoneIn.addEventListener('input', () => {
    const raw = phoneIn.value.trim();
    if (!raw) {
      phoneHint.textContent = '';
      onValidPhone(undefined);
      return;
    }
    const valid = normalizeIndianMobile(raw);
    phoneHint.textContent = valid
      ? 'WhatsApp RSVP button added to guest pass.'
      : 'Enter a valid 10-digit Indian mobile.';
    onValidPhone(valid ?? undefined);
  });
  phoneRow.append(
    el('label', {
      className: 'ag3-label',
      text: 'Host WhatsApp (optional RSVP)',
      attrs: { for: 'ag3-host-phone' },
    }),
    phoneIn,
    phoneHint,
  );
  return phoneRow;
}

function buildGuestQrCard(plan: FinalPlan, sheet: readonly RunSheetItem[]): HTMLElement {
  const card = el('section', { className: 'ag3-card ag3-qr-card' });
  const qrHost = el('div', { className: 'ag3-panel', attrs: { 'aria-live': 'polite' } });
  const phoneRow = buildHostPhoneRow((phone) => {
    renderQrBody(qrHost, plan, sheet, phone);
  });
  card.append(
    el('h3', { className: 'ag3-headline', text: 'Guest QR pass' }),
    el('p', {
      className: 'ag3-muted',
      text: 'Scan at the welcome desk or print as a table card — read-only schedule, directions, calendar, and optional WhatsApp RSVP.',
    }),
    phoneRow,
    qrHost,
  );
  renderQrBody(qrHost, plan, sheet);
  return card;
}

function buildCrewLinksCard(plan: FinalPlan): HTMLElement {
  const card = el('section', { className: 'ag3-card' });
  const row = el('div', { className: 'ag3-btn-row' });
  for (const role of CREW_ROLES) {
    row.append(
      buildExternalLink(
        `${role.toUpperCase()} cues`,
        buildCrewHash(plan, role),
        'btn btn-secondary btn-compact',
      ),
    );
  }
  card.append(
    el('h3', { className: 'ag3-subhead', text: 'Crew & volunteer phone links' }),
    el('p', {
      className: 'ag3-muted',
      text: 'Share a role-filtered checklist so each team only sees their own cues.',
    }),
    row,
  );
  return card;
}

function buildRunSheetList(sheet: readonly RunSheetItem[]): HTMLOListElement {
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
  return list;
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
    buildRunSheetList(sheet),
  );
  wrap.append(
    buildMelaTabHeader({
      stepEyebrow: 'STEP 04 · SHARE & EVENT DAY',
      title: 'Event-day command & guest pass',
      subtitle: 'Big-screen live run-sheet, role crew links & printable guest QR pass',
      icon: 'clock',
      accent: 'marigold',
    }),
    liveCard,
    buildCrewLinksCard(plan),
    buildGuestQrCard(plan, sheet),
  );
  return wrap;
}

/** Tool tab descriptor for F9/F10/R2 ("Event day"). */
export const EVENT_DAY_TOOL_TAB: ToolTab = {
  key: 'event-day',
  label: 'Event day',
  build: buildEventDayPanel,
};
