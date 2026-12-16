/**
 * @module ui/tab-schedule-budget
 * Pure DOM builders for the Schedule timeline tab (marigold thread, coloured
 * phase pills, calendar chips, event-day celebration card) and the Budget tab
 * (3 stat cards with icons, Utsav palette bars, 1px ledger table, Market check).
 */
import { formatDateLong, isIsoDate } from '../core/dates';
import type { BudgetLine, FinalPlan, ScheduleItem, SchedulePhase } from '../core/types';
import { buildMarketCheckCard } from './ag1/market-check';
import { buildRangoliDonut } from './ag1/rangoli-donut';
import { calendarIcon, sparklesIcon, statIcon } from './ag1/utsav-icons';
import { PHASE_LABELS, PHASE_ORDER, UI } from './constants';
import { el, scrollRegion, setCssVar } from './dom';
import { formatRupees } from './format';
import { type BudgetInsights, computeBudgetInsights } from './insights';

function safeFormatDate(iso: string): string {
  return isIsoDate(iso) ? formatDateLong(iso) : iso;
}

function buildScheduleItem(
  item: ScheduleItem,
  phase: SchedulePhase,
  startTime?: string,
): HTMLElement {
  const isEventDay = phase === 'event-day';
  const li = el('li', {
    className: `timeline-item ag1-tl-item ${isEventDay ? 'ag1-event-day-card ag1-arch-card' : ''}`,
  });
  const dateChip = el('span', { className: 'ag1-date-chip' });
  dateChip.append(
    calendarIcon(),
    el('time', {
      className: 'timeline-date',
      text: safeFormatDate(item.date),
      attrs: { datetime: item.date },
    }),
  );
  const titleWrap = el('span', { className: 'ag1-tl-title-wrap' });
  if (isEventDay) {
    const toran = el('span', { className: 'ag1-toran-mini', attrs: { 'aria-hidden': 'true' } });
    titleWrap.append(toran, sparklesIcon());
  }
  titleWrap.append(el('span', { className: 'timeline-title', text: item.title }));
  if (isEventDay) {
    titleWrap.append(
      el('span', {
        className: 'ag1-poster-num ag1-event-time',
        text: startTime ?? '18:00',
      }),
    );
  }
  li.append(dateChip, titleWrap);
  return li;
}

/**
 * Builds the invitation-style Schedule timeline grouped by phase on a marigold garland thread.
 * @param items Dated schedule items.
 * @param startTime Optional 24h event start time shown in poster numerals on the event-day arch.
 * @returns Container element with phase groups and timelines.
 */
export function buildSchedulePanel(
  items: readonly ScheduleItem[],
  startTime?: string,
): HTMLElement {
  const wrap = el('div', {
    className: 'schedule-phases ag1-utsav-schedule ag1-invitation-schedule',
  });
  for (const phase of PHASE_ORDER) {
    const group = items.filter((item) => item.phase === phase);
    if (group.length === 0) continue;
    const section = el('section', { className: `phase-group phase-${phase}` });
    section.append(
      el('h3', {
        className: `phase-title ag1-phase-pill ag1-phase-${phase}`,
        text: PHASE_LABELS[phase],
      }),
    );
    const list = el('ol', { className: 'timeline ag1-marigold-timeline' });
    for (const item of group) {
      list.append(buildScheduleItem(item, phase, startTime));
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
  const pairs: readonly [string, string, 'guest' | 'shield' | 'pie'][] = [
    ['Per guest', formatRupees(insights.perGuest), 'guest'],
    ['Contingency', `${insights.contingencyPct.toFixed(1)}%`, 'shield'],
    ['Largest share', `${insights.largestCategory} (${insights.largestPct.toFixed(1)}%)`, 'pie'],
  ];
  for (const [label, value, iconKind] of pairs) {
    const item = el('div', { className: 'insight-item ag1-arch-stat' });
    const dt = el('dt', { className: 'insight-label' });
    dt.append(statIcon(iconKind), el('span', { text: label }));
    item.append(dt, el('dd', { className: 'insight-value mono', text: value }));
    strip.append(item);
  }
  return strip;
}

const UTSAV_PALETTE_COUNT = 5;

function buildBudgetBars(lines: readonly BudgetLine[], total: number): HTMLElement {
  const list = el('ul', { className: 'budget-bars', attrs: { 'aria-label': 'Budget shares' } });
  const safeTotal = total > 0 ? total : 1;
  lines.forEach((line, idx) => {
    const rawPct = (line.amount / safeTotal) * UI.percentMultiplier;
    const pct = Math.max(0, Math.min(UI.percentMultiplier, rawPct));
    const row = el('li', {
      className: `budget-bar-row ag1-utsav-bar-${String(idx % UTSAV_PALETTE_COUNT)}`,
    });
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
  });
  return list;
}

function buildBudgetTableBody(lines: readonly BudgetLine[], safeTotal: number): HTMLElement {
  const tbody = el('tbody');
  for (const line of lines) {
    const pct = ((line.amount / safeTotal) * UI.percentMultiplier).toFixed(1);
    const tr = el('tr', { attrs: { 'data-budget-category': line.category } });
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
  const wrap = scrollRegion('Budget breakdown table');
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
  wrap.append(table);
  return wrap;
}

/**
 * Builds the Budget tab panel with 3 stat cards, Utsav bars, 1px ledger table,
 * and Market check card.
 * @param plan Finished event plan.
 * @returns Budget panel container element.
 */
export function buildBudgetPanel(plan: FinalPlan): HTMLElement {
  const wrap = el('div', { className: 'budget-panel' });
  const insights = computeBudgetInsights(plan);
  wrap.append(
    buildRangoliDonut(plan),
    buildInsightStrip(insights),
    buildBudgetBars(plan.budget, insights.total),
    buildBudgetTable(plan.budget, insights.total),
    buildMarketCheckCard(plan),
  );
  return wrap;
}
