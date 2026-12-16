/**
 * @module ui/tab-schedule-budget
 * Pure DOM builders for the Schedule timeline tab and the Budget split tab
 * (including the per-guest / contingency / largest-category insight strip).
 */
import { formatDateLong, isIsoDate } from '../core/dates';
import type { BudgetLine, FinalPlan, ScheduleItem } from '../core/types';
import { PHASE_LABELS, PHASE_ORDER, UI } from './constants';
import { el, scrollRegion, setCssVar } from './dom';
import { formatRupees } from './format';
import { type BudgetInsights, computeBudgetInsights } from './insights';
import { buildMarketCheckCard } from './ag1/market-check';

function safeFormatDate(iso: string): string {
  return isIsoDate(iso) ? formatDateLong(iso) : iso;
}

/**
 * Builds the vertical Schedule timeline grouped by phase.
 * @param items Dated schedule items.
 * @returns Container element with phase groups and timelines.
 */
export function buildSchedulePanel(items: readonly ScheduleItem[]): HTMLElement {
  const wrap = el('div', { className: 'schedule-phases' });
  for (const phase of PHASE_ORDER) {
    const group = items.filter((item) => item.phase === phase);
    if (group.length === 0) continue;
    const section = el('section', { className: 'phase-group' });
    section.append(el('h3', { className: 'phase-title', text: PHASE_LABELS[phase] }));
    const list = el('ol', { className: 'timeline' });
    for (const item of group) {
      const li = el('li', { className: 'timeline-item' });
      li.append(
        el('time', {
          className: 'timeline-date',
          text: safeFormatDate(item.date),
          attrs: { datetime: item.date },
        }),
        el('span', { className: 'timeline-title', text: item.title }),
      );
      list.append(li);
    }
    section.append(list);
    wrap.append(section);
  }
  return wrap;
}

function buildInsightStrip(insights: BudgetInsights): HTMLElement {
  const strip = el('dl', {
    className: 'insight-strip',
    attrs: { 'aria-label': 'Budget insights' },
  });
  const pairs: readonly [string, string][] = [
    ['Per guest', formatRupees(insights.perGuest)],
    ['Contingency', `${insights.contingencyPct.toFixed(1)}%`],
    ['Largest share', `${insights.largestCategory} (${insights.largestPct.toFixed(1)}%)`],
  ];
  for (const [label, value] of pairs) {
    const item = el('div', { className: 'insight-item' });
    item.append(
      el('dt', { className: 'insight-label', text: label }),
      el('dd', { className: 'insight-value mono', text: value }),
    );
    strip.append(item);
  }
  return strip;
}

function buildBudgetBars(lines: readonly BudgetLine[], total: number): HTMLElement {
  const list = el('ul', { className: 'budget-bars', attrs: { 'aria-label': 'Budget shares' } });
  const safeTotal = total > 0 ? total : 1;
  for (const line of lines) {
    const rawPct = (line.amount / safeTotal) * UI.percentMultiplier;
    const pct = Math.max(0, Math.min(UI.percentMultiplier, rawPct));
    const row = el('li', { className: 'budget-bar-row' });
    const head = el('div', { className: 'budget-bar-head' });
    head.append(
      el('span', { className: 'budget-bar-cat', text: line.category }),
      el('span', {
        className: 'budget-bar-val',
        text: `${formatRupees(line.amount)} (${pct.toFixed(1)}%)`,
      }),
    );
    const track = el('div', { className: 'budget-bar-track', attrs: { 'aria-hidden': 'true' } });
    const fill = el('div', { className: 'budget-bar-fill' });
    setCssVar(fill, '--bar-pct', `${pct.toFixed(2)}%`);
    track.append(fill);
    row.append(head, track);
    list.append(row);
  }
  return list;
}

function buildBudgetTableBody(lines: readonly BudgetLine[], safeTotal: number): HTMLElement {
  const tbody = el('tbody');
  for (const line of lines) {
    const pct = ((line.amount / safeTotal) * UI.percentMultiplier).toFixed(1);
    const tr = el('tr');
    tr.append(
      el('td', { className: 'cell-strong', text: line.category }),
      el('td', { className: 'cell-muted', text: line.note }),
      el('td', { className: 'num mono', text: `${pct}%` }),
      el('td', { className: 'num mono', text: formatRupees(line.amount) }),
    );
    tbody.append(tr);
  }
  return tbody;
}

function buildBudgetTable(lines: readonly BudgetLine[], total: number): HTMLElement {
  const scrollWrap = scrollRegion('Budget table');
  const table = el('table', { className: 'budget-table' });
  const thead = el('thead');
  const headRow = el('tr');
  headRow.append(
    el('th', { text: 'Category', attrs: { scope: 'col' } }),
    el('th', { text: 'Note', attrs: { scope: 'col' } }),
    el('th', { className: 'num', text: 'Share', attrs: { scope: 'col' } }),
    el('th', { className: 'num', text: 'Amount', attrs: { scope: 'col' } }),
  );
  thead.append(headRow);
  const tfoot = el('tfoot');
  const totalRow = el('tr');
  totalRow.append(
    el('th', { text: 'Total', attrs: { scope: 'row', colspan: '2' } }),
    el('td', { className: 'num mono', text: '100.0%' }),
    el('td', { className: 'num mono cell-strong', text: formatRupees(total) }),
  );
  tfoot.append(totalRow);
  table.append(thead, buildBudgetTableBody(lines, total > 0 ? total : 1), tfoot);
  scrollWrap.append(table);
  return scrollWrap;
}

/**
 * Builds the Budget tab panel with insight strip, horizontal bars, and exact-sum table.
 * @param plan Finished event plan.
 * @returns Budget panel container element.
 */
export function buildBudgetPanel(plan: FinalPlan): HTMLElement {
  const wrap = el('div', { className: 'budget-panel' });
  const insights = computeBudgetInsights(plan);
  wrap.append(
    buildInsightStrip(insights),
    buildBudgetBars(plan.budget, insights.total),
    buildBudgetTable(plan.budget, insights.total),
    buildMarketCheckCard(plan),
  );
  return wrap;
}
