/**
 * @module ui/ag2/argument-view
 * Enhanced "Live send-backs & fixes" view for the Agent room:
 * - Red-ink SVG underline drawn left-to-right on send-back (~500 ms)
 * - Hand-drawn red strike-through on objection + green "✓ FIXED" corner stamp (~250 ms)
 * - Formatted "₹A → ₹B" rupee diffs in the fix text via `appendRupeeDiffNodes`
 */
import type { AgentEvent } from '../../core/types';
import {
  extractArgumentThreads,
  type ArgumentThread,
  type ArgumentViewHandle,
} from '../agent-arguments';
import { WORKSTREAM_LABELS } from '../constants';
import { clear, el } from '../dom';
import { appendRupeeDiffNodes } from './rupee-diff';

const SVG_NS = 'http://www.w3.org/2000/svg';
const RELEVANT_KINDS = new Set<AgentEvent['kind']>(['reject', 'revise', 'repair']);

function buildRedUnderlineSvg(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'arg-red-underline');
  svg.setAttribute('viewBox', '0 0 240 12');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('class', 'arg-red-underline-path');
  path.setAttribute('d', 'M2 8.5C58 4 148 3.5 238 7.5');
  svg.append(path);
  return svg;
}

function buildAfterColumn(thread: ArgumentThread): HTMLElement {
  const isFixed = Boolean(thread.fixMessage);
  const col = el('div', {
    className: isFixed ? 'arg-step arg-after arg-after-in' : 'arg-step arg-pending',
  });
  const heading = isFixed
    ? thread.fixKind === 'repair'
      ? `Round ${String(thread.fixRound ?? thread.rejectRound)} · Repaired by rules`
      : `Round ${String(thread.fixRound ?? thread.rejectRound + 1)} · Fixed`
    : 'Revising…';
  const body = el('p', { className: 'arg-step-text' });
  if (thread.fixMessage) appendRupeeDiffNodes(body, thread.fixMessage);
  else body.textContent = 'Workhorse is revising this workstream.';
  col.append(el('span', { className: 'arg-step-label', text: heading }), body);
  return col;
}

function buildBeforeColumn(thread: ArgumentThread, isFixed: boolean): HTMLElement {
  const col = el('div', {
    className: isFixed ? 'arg-step arg-before arg-before-struck' : 'arg-step arg-before',
  });
  col.append(
    el('span', {
      className: 'arg-step-label',
      text: `Round ${String(thread.rejectRound)} · Sent back`,
    }),
    el('p', { className: 'arg-step-text arg-objection-text', text: thread.rejectReason }),
    buildRedUnderlineSvg(),
  );
  return col;
}

function renderCard(thread: ArgumentThread): HTMLElement {
  const isFixed = Boolean(thread.fixMessage);
  const card = el('li', {
    className: isFixed ? 'arg-card arg-card-resolved' : 'arg-card arg-card-new',
  });
  const top = el('div', { className: 'arg-header' });
  top.append(
    el('span', { className: 'chip', text: WORKSTREAM_LABELS[thread.workstream] }),
    el('span', {
      className: isFixed ? 'stamp stamp-approve' : 'stamp stamp-reject',
      text: isFixed ? 'RESOLVED' : 'IN REVISION',
    }),
  );
  if (isFixed) card.append(el('span', { className: 'stamp arg-fixed-stamp', text: '✓ FIXED' }));
  const columns = el('div', { className: 'arg-flow' });
  columns.append(
    buildBeforeColumn(thread, isFixed),
    el('span', { className: 'arg-arrow', text: '→', attrs: { 'aria-hidden': 'true' } }),
    buildAfterColumn(thread),
  );
  card.append(top, columns);
  return card;
}

/**
 * Creates the enhanced live "Live send-backs & fixes" view with red-pen SVG
 * underlines, strike-throughs, corner FIXED stamps, and rupee diff formatting.
 * @returns Handle with `container`, `reset()`, and `pushEvent()`.
 */
export function createRedPenArgumentView(): ArgumentViewHandle {
  const history: AgentEvent[] = [];
  const itemsList = el('ol', { className: 'arg-list' });
  const section = el('div', { className: 'arg-panel is-hidden' });
  section.append(
    el('h3', { className: 'arg-heading', text: 'Live send-backs & fixes' }),
    itemsList,
  );

  const syncDom = (): void => {
    const cards = extractArgumentThreads(history).map(renderCard);
    section.classList.toggle('is-hidden', cards.length === 0);
    clear(itemsList);
    itemsList.append(...cards);
  };

  return {
    container: section,
    reset: () => {
      history.splice(0);
      syncDom();
    },
    pushEvent: (ev: AgentEvent) => {
      history.push(ev);
      if (RELEVANT_KINDS.has(ev.kind)) syncDom();
    },
  };
}
