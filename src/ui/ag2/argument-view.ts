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

function buildResolutionStep(thread: ArgumentThread): HTMLElement {
  const after = el('div', {
    className: thread.fixMessage ? 'arg-step arg-after arg-after-in' : 'arg-step arg-pending',
  });
  const afterLabel = thread.fixMessage
    ? thread.fixKind === 'repair'
      ? `Round ${String(thread.fixRound ?? thread.rejectRound)} · Repaired by rules`
      : `Round ${String(thread.fixRound ?? thread.rejectRound + 1)} · Fixed`
    : 'Revising…';
  const textEl = el('p', { className: 'arg-step-text' });
  if (thread.fixMessage) {
    appendRupeeDiffNodes(textEl, thread.fixMessage);
  } else {
    textEl.textContent = 'Workhorse is revising this workstream.';
  }
  after.append(el('span', { className: 'arg-step-label', text: afterLabel }), textEl);
  return after;
}

function buildThreadCard(thread: ArgumentThread): HTMLElement {
  const resolved = Boolean(thread.fixMessage);
  const item = el('li', {
    className: resolved ? 'arg-card arg-card-resolved' : 'arg-card arg-card-new',
  });
  const header = el('div', { className: 'arg-header' });
  header.append(
    el('span', { className: 'chip', text: WORKSTREAM_LABELS[thread.workstream] }),
    el('span', {
      className: resolved ? 'stamp stamp-approve' : 'stamp stamp-reject',
      text: resolved ? 'RESOLVED' : 'IN REVISION',
    }),
  );
  if (resolved) {
    item.append(el('span', { className: 'stamp arg-fixed-stamp', text: '✓ FIXED' }));
  }
  const before = el('div', {
    className: resolved ? 'arg-step arg-before arg-before-struck' : 'arg-step arg-before',
  });
  before.append(
    el('span', {
      className: 'arg-step-label',
      text: `Round ${String(thread.rejectRound)} · Sent back`,
    }),
    el('p', { className: 'arg-step-text arg-objection-text', text: thread.rejectReason }),
    buildRedUnderlineSvg(),
  );
  const arrow = el('span', { className: 'arg-arrow', text: '→', attrs: { 'aria-hidden': 'true' } });
  const flow = el('div', { className: 'arg-flow' });
  flow.append(before, arrow, buildResolutionStep(thread));
  item.append(header, flow);
  return item;
}

/**
 * Creates the enhanced live "Live send-backs & fixes" view with red-pen SVG
 * underlines, strike-throughs, corner FIXED stamps, and rupee diff formatting.
 * @returns Handle with `container`, `reset()`, and `pushEvent()`.
 */
export function createRedPenArgumentView(): ArgumentViewHandle {
  const container = el('div', { className: 'arg-panel is-hidden' });
  const heading = el('h3', { className: 'arg-heading', text: 'Live send-backs & fixes' });
  const list = el('ol', { className: 'arg-list' });
  container.append(heading, list);
  const events: AgentEvent[] = [];

  const render = (): void => {
    const threads = extractArgumentThreads(events);
    container.classList.toggle('is-hidden', threads.length === 0);
    clear(list);
    for (const thread of threads) {
      list.append(buildThreadCard(thread));
    }
  };

  return {
    container,
    reset() {
      events.length = 0;
      render();
    },
    pushEvent(event: AgentEvent) {
      events.push(event);
      if (event.kind === 'reject' || event.kind === 'revise' || event.kind === 'repair') {
        render();
      }
    },
  };
}
