/**
 * @module ui/ag2/argument-view
 * Utsav "Live send-backs & fixes" view for the Agent room:
 * - One clean white card per workstream
 * - Left: sindoor-tint "Sent back" pill + objection (thin sindoor strike when fixed)
 * - Centre: arrow icon inside a marigold circle
 * - Right: mehendi-tint "Fixed" pill + concrete change with ₹A -> ₹B diff formatting
 */
import type { AgentEvent } from '../../core/types';
import {
  extractArgumentThreads,
  type ArgumentThread,
  type ArgumentViewHandle,
} from '../agent-arguments';
import { buildUtsavIcon } from '../ag3/icons';
import { WORKSTREAM_LABELS } from '../constants';
import { clear, el } from '../dom';
import { appendRupeeDiffNodes } from './rupee-diff';

const RELEVANT_KINDS = new Set<AgentEvent['kind']>(['reject', 'revise', 'repair']);

function buildAfterColumn(thread: ArgumentThread): HTMLElement {
  const isFixed = Boolean(thread.fixMessage);
  const col = el('div', {
    className: isFixed ? 'arg-step arg-after arg-after-in' : 'arg-step arg-pending',
  });
  const pill = el('span', {
    className: isFixed ? 'arg-pill arg-pill-fixed arg-fixed-stamp' : 'arg-pill arg-pill-pending',
  });
  if (isFixed) {
    if (typeof document !== 'undefined' && typeof document.createElementNS === 'function') {
      pill.append(buildUtsavIcon('check', 'utsav-icon utsav-icon-xs'));
    }
    pill.append(
      el('span', {
        text: thread.fixKind === 'repair' ? 'Repaired by rules' : 'Fixed',
      }),
    );
  } else {
    pill.textContent = 'Revising…';
  }
  const roundMeta = isFixed
    ? `Round ${String(thread.fixRound ?? thread.rejectRound + 1)}`
    : `Round ${String(thread.rejectRound + 1)}`;
  const head = el('div', { className: 'arg-step-head' });
  head.append(pill, el('span', { className: 'arg-step-round', text: roundMeta }));
  const body = el('p', { className: 'arg-step-text' });
  if (thread.fixMessage) appendRupeeDiffNodes(body, thread.fixMessage);
  else body.textContent = 'Workhorse is revising this workstream.';
  col.append(head, body);
  return col;
}

function buildBeforeColumn(thread: ArgumentThread, isFixed: boolean): HTMLElement {
  const col = el('div', {
    className: isFixed ? 'arg-step arg-before arg-before-struck' : 'arg-step arg-before',
  });
  const head = el('div', { className: 'arg-step-head' });
  head.append(
    el('span', { className: 'arg-pill arg-pill-sentback', text: 'Sent back' }),
    el('span', { className: 'arg-step-round', text: `Round ${String(thread.rejectRound)}` }),
  );
  col.append(
    head,
    el('p', { className: 'arg-step-text arg-objection-text', text: thread.rejectReason }),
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
      className: isFixed ? 'arg-status-pill arg-status-fixed' : 'arg-status-pill arg-status-open',
      text: isFixed ? 'Resolved' : 'In revision',
    }),
  );
  const arrowCircle = el('span', {
    className: 'arg-arrow-circle',
    attrs: { 'aria-hidden': 'true' },
  });
  if (typeof document !== 'undefined' && typeof document.createElementNS === 'function') {
    arrowCircle.append(buildUtsavIcon('arrow-right', 'utsav-icon utsav-icon-sm'));
  } else {
    arrowCircle.textContent = '→';
  }
  const columns = el('div', { className: 'arg-flow' });
  columns.append(buildBeforeColumn(thread, isFixed), arrowCircle, buildAfterColumn(thread));
  card.append(top, columns);
  return card;
}

/**
 * Creates the live "Live send-backs & fixes" view with Utsav cards, sindoor
 * and mehendi pills, marigold arrow circles, and rupee diff formatting.
 *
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
