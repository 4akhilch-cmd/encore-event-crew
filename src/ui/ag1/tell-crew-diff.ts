/**
 * @module ui/ag1/tell-crew-diff
 * Pure DOM builders for "heard: ..." brief chips (parser vs AI badges) and
 * the "Ask the crew" before -> after what-if diff card.
 */
import type { ParsedBriefKey } from '../../core/ag1/parse-brief';
import type { WhatIfResult } from '../../core/ag1/what-if';
import type { EventInput } from '../../core/types';
import { el, setCssVar } from '../dom';
import { formatRupees } from '../format';

/** Metadata for one filled field chip. */
export interface FilledChip {
  readonly key: ParsedBriefKey;
  readonly heard: string;
  readonly origin: 'parser' | 'ai';
}

const FIELD_LABELS: Readonly<Record<ParsedBriefKey, string>> = {
  eventType: 'Type',
  eventDate: 'Date',
  budget: 'Budget',
  guests: 'Guests',
  city: 'City',
  venue: 'Venue',
  startTime: 'Time',
};

/**
 * Builds the list of "heard: ..." chips distinguishing parser vs AI fills.
 * @param chips Filled field chip entries.
 * @returns Container element with accessible status list.
 */
export function buildHeardChips(chips: readonly FilledChip[]): HTMLElement {
  const wrap = el('ul', {
    className: 'ag1-heard-list',
    attrs: { 'aria-label': 'Extracted event fields' },
  });
  chips.forEach((chip, idx) => {
    const li = el('li', { className: `ag1-heard-chip ag1-origin-${chip.origin}` });
    setCssVar(li, '--chip-delay', `${String(idx * 90)}ms`);
    li.append(
      el('span', { className: 'ag1-chip-label', text: `${FIELD_LABELS[chip.key]}:` }),
      el('span', { className: 'ag1-chip-val', text: `heard: "${chip.heard}"` }),
      el('span', {
        className: 'ag1-chip-badge',
        text: chip.origin === 'ai' ? 'AI' : 'Rules',
      }),
    );
    wrap.append(li);
  });
  return wrap;
}

function buildDiffTable(result: WhatIfResult): HTMLElement {
  const table = el('table', { className: 'ag1-diff-table' });
  const thead = el('thead');
  const hr = el('tr');
  hr.append(
    el('th', { text: 'Category', attrs: { scope: 'col' } }),
    el('th', { className: 'num', text: 'Before', attrs: { scope: 'col' } }),
    el('th', { className: 'num', text: 'After', attrs: { scope: 'col' } }),
    el('th', { className: 'num', text: 'Delta', attrs: { scope: 'col' } }),
  );
  thead.append(hr);
  const tbody = el('tbody');
  for (const row of result.lineDiffs) {
    const sign = row.delta > 0 ? '+' : '';
    const tr = el('tr');
    tr.append(
      el('td', { text: row.category }),
      el('td', { className: 'num mono', text: formatRupees(row.before) }),
      el('td', { className: 'num mono', text: formatRupees(row.after) }),
      el('td', {
        className: `num mono ${row.delta > 0 ? 'ag1-delta-up' : row.delta < 0 ? 'ag1-delta-down' : ''}`,
        text: `${sign}${formatRupees(row.delta)}`,
      }),
    );
    tbody.append(tr);
  }
  table.append(thead, tbody);
  return table;
}

/**
 * Builds the before -> after what-if diff card with explanation and re-plan CTA.
 * @param result Deterministic what-if evaluation result.
 * @param explanation One-sentence explanation (Gemini or fallback).
 * @param onReplan Callback invoked when user clicks "Re-plan with this".
 * @returns Card container element.
 */
export function buildWhatIfCard(
  result: WhatIfResult,
  explanation: string,
  onReplan: (next: EventInput) => void,
): HTMLElement {
  const card = el('div', { className: 'ag1-whatif-card' });
  card.append(el('p', { className: 'ag1-whatif-answer', text: explanation }));
  if (!result.understood) return card;

  const bigDiff = el('p', {
    className: 'ag1-whatif-big-diff mono',
    text: `${String(result.guestsBefore)} → ${String(result.guestsAfter)} guests · ${formatRupees(result.budgetBefore)} → ${formatRupees(result.budgetAfter)}`,
  });
  const summary = el('p', {
    className: 'ag1-whatif-meta mono',
    text: `Rule alerts after change: ${String(result.issuesAfter.length)}`,
  });
  const btn = el('button', {
    className: 'btn btn-primary ag1-replan-btn',
    text: 'Re-plan with this',
    attrs: { type: 'button' },
  });
  btn.addEventListener('click', () => {
    onReplan(result.nextInput);
  });
  card.append(bigDiff, summary, buildDiffTable(result), btn);
  return card;
}
