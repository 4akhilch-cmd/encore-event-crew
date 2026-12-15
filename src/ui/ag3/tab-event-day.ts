/**
 * @module ui/ag3/tab-event-day
 * F9 & F10 — "Event day" Results tab: renders the minute-by-minute run sheet,
 * "Open event-day mode" launch button (`#live=...`), and Guest QR pass section.
 */
import { deriveEventTitle, formatClockMin, generateRunSheet } from '../../core/ag3/run-sheet';
import type { FinalPlan } from '../../core/types';
import { encodeHashPayload, type LivePayload } from '../../lib/ag3/hash-payload';
import { el } from '../dom';
import { hashEventInput } from '../format';
import type { ToolTab } from '../tools/types';
import { buildExternalLink, resolvePlanCity } from './shared';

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
  wrap.append(liveCard);
  return wrap;
}

/** Tool tab descriptor for F9/F10 ("Event day"). */
export const EVENT_DAY_TOOL_TAB: ToolTab = {
  key: 'event-day',
  label: 'Event day',
  build: buildEventDayPanel,
};
