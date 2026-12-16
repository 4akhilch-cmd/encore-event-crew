/**
 * @module ui/ag2/argument-view
 * N4 — Compact collapsible "Send-backs & fixes" summary bar under the group chat:
 * - One-line summary ("3 send-backs · 3 fixes"), default collapsed on phone,
 *   open on desktop
 * - Tight 2-column list of chip pairs (max-height 240px open): sindoor objection
 *   chip beside mehendi fixed chip with ₹A struck -> ₹B poster numerals
 */
import type { AgentEvent } from '../../core/types';
import {
  extractArgumentThreads,
  type ArgumentThread,
  type ArgumentViewHandle,
} from '../agent-arguments';
import { buildUtsavIcon } from '../ag3/icons';
import { mapCrewDisplayText, WORKSTREAM_LABELS } from '../constants';
import { clear, el } from '../dom';
import { appendRupeeDiffNodes } from './rupee-diff';

const RELEVANT_KINDS = new Set<AgentEvent['kind']>(['reject', 'revise', 'repair']);

function isMobileViewport(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 820px)').matches
  );
}

function formatSummaryCounts(threads: readonly ArgumentThread[]): string {
  const sent = threads.length;
  const fixed = threads.filter((t) => Boolean(t.fixMessage)).length;
  const sentLabel = `${String(sent)} ${sent === 1 ? 'send-back' : 'send-backs'}`;
  const fixedLabel = `${String(fixed)} ${fixed === 1 ? 'fix' : 'fixes'}`;
  return sent > 0 && fixed === sent
    ? `${sentLabel} · ${fixedLabel} · resolved`
    : `${sentLabel} · ${fixedLabel}`;
}

function buildFixChip(thread: ArgumentThread): HTMLElement {
  const isFixed = Boolean(thread.fixMessage);
  const chip = el('div', {
    className: isFixed ? 'arg-chip arg-chip-fixed arg-fixed-stamp' : 'arg-chip arg-chip-pending',
  });
  const tag = el('span', { className: 'arg-chip-tag' });
  if (
    isFixed &&
    typeof document !== 'undefined' &&
    typeof document.createElementNS === 'function'
  ) {
    tag.append(buildUtsavIcon('check', 'utsav-icon utsav-icon-xs'));
  }
  tag.append(
    el('span', {
      text: isFixed ? (thread.fixKind === 'repair' ? 'Repaired' : 'Fixed') : 'Revising…',
    }),
  );
  const body = el('p', { className: 'arg-chip-text' });
  if (thread.fixMessage) appendRupeeDiffNodes(body, mapCrewDisplayText(thread.fixMessage));
  else body.textContent = 'Karigar is revising this workstream.';
  chip.append(tag, body);
  return chip;
}

function renderPairRow(thread: ArgumentThread): HTMLElement {
  const isFixed = Boolean(thread.fixMessage);
  const row = el('li', {
    className: isFixed ? 'arg-pair-row arg-card-resolved' : 'arg-pair-row arg-card-new',
  });
  const before = el('div', {
    className: isFixed ? 'arg-chip arg-chip-sent arg-before-struck' : 'arg-chip arg-chip-sent',
  });
  before.append(
    el('span', {
      className: 'arg-chip-tag',
      text: `${WORKSTREAM_LABELS[thread.workstream]} · R${String(thread.rejectRound)}`,
    }),
    el('p', {
      className: 'arg-chip-text arg-objection-text',
      text: mapCrewDisplayText(thread.rejectReason),
    }),
  );
  row.append(before, buildFixChip(thread));
  return row;
}

/**
 * Creates the compact collapsible "Send-backs & fixes" summary bar under the
 * Agent room group chat.
 *
 * @returns Handle with `container`, `reset()`, and `pushEvent()`.
 */
export function createRedPenArgumentView(): ArgumentViewHandle {
  const history: AgentEvent[] = [];
  const section = el('div', { className: 'arg-panel is-hidden' });
  const details = el('details', { className: 'arg-details' });
  const summary = el('summary', { className: 'arg-summary' });
  const summaryTitle = el('h3', {
    className: 'arg-summary-title',
    text: 'Live send-backs & fixes',
  });
  const summaryCounts = el('span', { className: 'arg-summary-counts mono', text: '' });
  summary.append(summaryTitle, summaryCounts);
  const itemsList = el('ol', { className: 'arg-list' });
  details.append(summary, itemsList);
  section.append(details);

  const syncDom = (): void => {
    const threads = extractArgumentThreads(history);
    section.classList.toggle('is-hidden', threads.length === 0);
    summaryCounts.textContent = formatSummaryCounts(threads);
    clear(itemsList);
    itemsList.append(...threads.map(renderPairRow));
  };

  return {
    container: section,
    reset: () => {
      history.splice(0);
      details.open = !isMobileViewport();
      syncDom();
    },
    pushEvent: (ev: AgentEvent) => {
      history.push(ev);
      if (RELEVANT_KINDS.has(ev.kind)) syncDom();
    },
  };
}
