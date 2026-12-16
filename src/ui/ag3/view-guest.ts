/**
 * @module ui/ag3/view-guest
 * F10 — Phone-first, read-only Guest QR Pass (`#guest=<payload>`) plus safe
 * inline SVG QR renderer (`createElementNS`, no `innerHTML`, always black on white).
 */
import { encodeQr } from '../../core/ag3/qr';
import { formatClockMin, parseStartTimeMin } from '../../core/ag3/run-sheet';
import { formatDateLong, isIsoDate } from '../../core/dates';
import type { FinalPlan } from '../../core/types';
import {
  decodeHashPayload,
  GuestPayloadSchema,
  type GuestPayload,
} from '../../lib/ag3/hash-payload';
import { clear, el } from '../dom';
import { buildIcs } from '../export';
import type { AppView } from '../tools/types';
import { buildMandalaCorner, buildUtsavIcon } from './icons';
import {
  buildCopyCurrentLink,
  buildExternalLink,
  renderInvalidViewError,
  setViewTitle,
} from './shared';

const SVG_NS = 'http://www.w3.org/2000/svg';
const QUIET_ZONE = 4;
const REVOKE_MS = 1500;

/**
 * Renders a QR code for `text` as a dark-mode-safe inline `<svg>` built purely
 * with `createElementNS` (black modules on a white background + quiet zone).
 *
 * @param text - URL or string to encode.
 * @param ariaLabel - Accessible label for the QR graphic.
 * @returns Inline SVG element.
 */
export function buildQrSvg(text: string, ariaLabel: string): SVGSVGElement {
  const qr = encodeQr(text);
  const full = qr.size + QUIET_ZONE * 2;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${String(full)} ${String(full)}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', ariaLabel);
  svg.setAttribute('class', 'ag3-qr-svg');

  const bg = document.createElementNS(SVG_NS, 'rect');
  bg.setAttribute('width', String(full));
  bg.setAttribute('height', String(full));
  bg.setAttribute('fill', '#ffffff');
  svg.append(bg);

  const parts: string[] = [];
  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (qr.modules[r]?.[c]) {
        parts.push(`M${String(c + QUIET_ZONE)},${String(r + QUIET_ZONE)}h1v1h-1z`);
      }
    }
  }
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', parts.join(''));
  path.setAttribute('fill', '#000000');
  svg.append(path);
  return svg;
}

function downloadGuestIcs(guest: GuestPayload): void {
  const syntheticPlan: FinalPlan = {
    input: {
      eventType: guest.e,
      eventDate: guest.d,
      budget: 1000,
      guests: 10,
      city: guest.c,
      ...(guest.v ? { venue: guest.v } : {}),
      startTime: guest.s,
      today: guest.d,
    },
    mastermind: { summary: guest.t, tasks: [] },
    schedule: [{ id: 'guest-main', date: guest.d, title: guest.t, phase: 'event-day' }],
    budget: [],
    checklist: [],
    rounds: { schedule: 0, budget: 0, checklist: 0 },
    repaired: [],
    events: [],
    source: 'fallback',
  };
  const ics = buildIcs(syntheticPlan);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = el('a', {
    attrs: { href: url, download: `encore-guest-${guest.d}.ics` },
  });
  document.body.append(a);
  a.click();
  a.remove();
  globalThis.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, REVOKE_MS);
}

function buildGuestHighlights(highlights: GuestPayload['h']): HTMLElement {
  const list = el('ul', { className: 'ag3-guest-highlights' });
  for (const [time, title] of highlights) {
    const li = el('li');
    li.append(el('span', { className: 'mono', text: time }), el('span', { text: ` ${title}` }));
    list.append(li);
  }
  return list;
}

function buildDirectionsPill(city: string): HTMLAnchorElement {
  const link = el('a', {
    className: 'btn btn-primary ag3-directions-pill',
    attrs: {
      href: `https://www.openstreetmap.org/search?query=${encodeURIComponent(city)}`,
      target: '_blank',
      rel: 'noopener noreferrer',
    },
  });
  link.append(
    buildUtsavIcon('compass', 'utsav-icon utsav-icon-sm'),
    el('span', { text: 'Get directions' }),
  );
  return link;
}

function buildGuestActions(guest: GuestPayload): HTMLElement {
  const actions = el('div', { className: 'ag3-btn-row ag3-invite-actions' });
  const calBtn = el('button', {
    className: 'btn btn-secondary ag3-pill-btn',
    text: 'Add to calendar (.ics)',
    attrs: { type: 'button' },
  });
  calBtn.addEventListener('click', () => {
    downloadGuestIcs(guest);
  });
  actions.append(buildDirectionsPill(guest.c), calBtn);
  if (guest.p) {
    const rsvpText = `Hi! Confirming my RSVP for ${guest.t} on ${guest.d}.`;
    actions.append(
      buildExternalLink(
        'RSVP on WhatsApp',
        `https://wa.me/${encodeURIComponent(guest.p)}?text=${encodeURIComponent(rsvpText)}`,
        'btn btn-primary ag3-pill-btn',
      ),
    );
  }
  actions.append(
    buildCopyCurrentLink('Copy pass link'),
    el('a', {
      className: 'btn btn-secondary btn-compact',
      text: '← Back to planner',
      attrs: { href: '/' },
    }),
  );
  return actions;
}

function buildMetaLine(icon: 'calendar' | 'map-pin', text: string, className: string): HTMLElement {
  const row = el('p', { className: `ag3-invite-meta ${className}` });
  row.append(buildUtsavIcon(icon, 'utsav-icon utsav-icon-sm'), el('span', { text }));
  return row;
}

function buildInviteFront(guest: GuestPayload, onFlip: () => void): HTMLElement {
  const front = el('section', { className: 'ag3-flip-face ag3-flip-front ag3-invite-card' });
  const frame = el('div', { className: 'ag3-invite-frame' });
  const dateLabel = isIsoDate(guest.d) ? formatDateLong(guest.d) : guest.d;
  const timeLabel = formatClockMin(parseStartTimeMin(guest.s));
  const venueLabel = guest.v ? `${guest.v} · ${guest.c}` : guest.c;
  const flipBtn = el('button', {
    className: 'btn btn-primary ag3-flip-btn ag3-pill-btn',
    text: 'Flip for directions, RSVP & QR ↻',
    attrs: { type: 'button' },
  });
  flipBtn.addEventListener('click', onFlip);

  front.append(
    el('span', { className: 'ag3-cusped-arch', attrs: { 'aria-hidden': 'true' } }),
    buildMandalaCorner('tl'),
    buildMandalaCorner('tr'),
    buildMandalaCorner('bl'),
    buildMandalaCorner('br'),
  );
  frame.append(
    el('span', { className: 'ag3-invite-eyebrow', text: 'YOU ARE INVITED · GUEST PASS' }),
    el('h1', { className: 'ag3-headline ag3-invite-title', text: guest.t }),
    buildMetaLine('calendar', `${dateLabel} · ${timeLabel}`, 'mono ag3-guest-when'),
    buildMetaLine('map-pin', venueLabel, 'ag3-guest-where'),
  );
  if (guest.h.length > 0) {
    frame.append(
      el('h2', { className: 'ag3-subhead', text: 'Schedule highlights' }),
      buildGuestHighlights(guest.h),
    );
  }
  if (guest.n) {
    frame.append(el('p', { className: 'ag3-guest-notes', text: `Note / dress code: ${guest.n}` }));
  }
  frame.append(flipBtn);
  front.append(frame);
  return front;
}

function buildInviteBack(guest: GuestPayload, onFlip: () => void): HTMLElement {
  const back = el('section', { className: 'ag3-flip-face ag3-flip-back ag3-invite-card' });
  const frame = el('div', { className: 'ag3-invite-frame ag3-invite-back-frame' });
  const flipBtn = el('button', {
    className: 'btn btn-secondary btn-compact ag3-pill-btn',
    text: '← View invitation front',
    attrs: { type: 'button' },
  });
  flipBtn.addEventListener('click', onFlip);
  const qrUrl =
    typeof window !== 'undefined' && window.location.href ? window.location.href : '#guest';
  frame.append(
    el('span', { className: 'ag3-invite-eyebrow', text: 'DIRECTIONS · RSVP · PASS QR' }),
    el('h2', { className: 'ag3-subhead ag3-invite-back-title', text: guest.t }),
    buildQrSvg(qrUrl, `QR code for ${guest.t} guest pass`),
    buildGuestActions(guest),
    flipBtn,
  );
  back.append(frame);
  return back;
}

function mountGuestView(guest: GuestPayload, root: HTMLElement): void {
  const page = el('main', { className: 'ag3-guest-page' });
  const scene = el('div', { className: 'ag3-flip-scene' });
  const card = el('article', { className: 'ag3-guest-card ag3-flip-card' });
  const toggleFlip = (): void => {
    card.classList.toggle('is-flipped');
  };
  card.append(buildInviteFront(guest, toggleFlip), buildInviteBack(guest, toggleFlip));
  scene.append(card);
  page.append(scene);
  clear(root);
  root.append(page);
}

/** Renders `#guest=<payload>` into `root`, or a friendly error on invalid payload. */
function renderGuestView(payload: string, root: HTMLElement): boolean {
  const decoded = decodeHashPayload(payload, GuestPayloadSchema);
  if (!decoded) {
    renderInvalidViewError(root, 'Guest pass');
    return true;
  }
  setViewTitle(`${decoded.t} — Guest Pass | Encore`);
  mountGuestView(decoded, root);
  return true;
}

/** Full-page AppView for `#guest=<payload>` guest QR pass. */
export const GUEST_APP_VIEW: AppView = {
  hashPrefix: 'guest',
  render: renderGuestView,
};
