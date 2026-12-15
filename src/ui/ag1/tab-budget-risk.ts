/**
 * @module ui/ag1/tab-budget-risk
 * "Budget risk" Results tab — 1,000-run seeded Monte Carlo simulation with
 * DOM histogram bars (heights via `setCssVar`), red-pen budget threshold line,
 * top-3 riskiest categories table, and Re-roll button.
 */
import { runBudgetMonteCarlo, type MonteCarloResult } from '../../core/ag1/monte-carlo';
import type { FinalPlan } from '../../core/types';
import { clear, el, scrollRegion, setCssVar } from '../dom';
import { formatRupees } from '../format';
import type { ToolTab } from '../tools/types';

const INITIAL_SEED = 202_612;
const SEED_STEP = 7_919;
const PERCENT_SCALE = 100;

function buildHistogramAxis(res: MonteCarloResult): HTMLElement {
  const axis = el('div', { className: 'ag1-hist-axis mono' });
  axis.append(
    el('span', { text: formatRupees(res.minTotal) }),
    el('span', { text: `P50: ${formatRupees(res.p50)}` }),
    el('span', { text: `P90: ${formatRupees(res.p90)}` }),
    el('span', { text: formatRupees(res.maxTotal) }),
  );
  return axis;
}

function buildHistogramChart(res: MonteCarloResult): HTMLElement {
  const wrap = el('div', { className: 'ag1-hist-wrap' });
  const chart = el('div', {
    className: 'ag1-hist-chart',
    attrs: {
      role: 'img',
      'aria-label': `20-bin cost distribution from ${formatRupees(res.minTotal)} to ${formatRupees(res.maxTotal)}`,
    },
  });
  for (const bin of res.histogram) {
    const col = el('div', { className: 'ag1-hist-col' });
    const bar = el('div', {
      className: `ag1-hist-bar ${bin.min > res.budget ? 'ag1-hist-over' : ''}`,
      attrs: {
        title: `${formatRupees(bin.min)}–${formatRupees(bin.max)}: ${String(bin.count)} runs`,
      },
    });
    setCssVar(bar, '--bar-h', `${String(bin.heightPct)}%`);
    col.append(bar);
    chart.append(col);
  }
  const budgetLine = el('div', {
    className: 'ag1-hist-budget-line',
    attrs: { 'aria-hidden': 'true' },
  });
  setCssVar(budgetLine, '--budget-x', `${res.budgetLinePct.toFixed(1)}%`);
  budgetLine.append(
    el('span', {
      className: 'ag1-hist-budget-tag mono',
      text: `Budget ${formatRupees(res.budget)}`,
    }),
  );
  chart.append(budgetLine);
  wrap.append(chart, buildHistogramAxis(res));
  return wrap;
}

function buildRiskTable(res: MonteCarloResult): HTMLElement {
  const wrap = scrollRegion('Riskiest budget lines');
  const table = el('table', { className: 'ag1-ledger-table' });
  const thead = el('thead');
  const hr = el('tr');
  for (const col of ['Riskiest line', 'Planned', 'Risk share', 'How to cap it']) {
    hr.append(el('th', { text: col, attrs: { scope: 'col' } }));
  }
  thead.append(hr);
  const tbody = el('tbody');
  for (const item of res.topRiskLines) {
    const tr = el('tr');
    tr.append(
      el('td', { className: 'cell-strong', text: item.category }),
      el('td', { className: 'mono', text: formatRupees(item.planned) }),
      el('td', {
        className: 'mono ag1-delta-up',
        text: `${String(item.varianceSharePct)}% (±${formatRupees(item.stdDev)})`,
      }),
      el('td', { text: item.tip }),
    );
    tbody.append(tr);
  }
  table.append(thead, tbody);
  wrap.append(table);
  return wrap;
}

function renderRiskContent(container: HTMLElement, res: MonteCarloResult): void {
  clear(container);
  const pct = Math.round(res.probWithinBudget * PERCENT_SCALE);
  const headline = el('p', {
    className: 'ag1-risk-headline',
    text: `${String(pct)}% chance you stay within ${formatRupees(res.budget)}. Bad-day total (P90): ${formatRupees(res.p90)}.`,
  });
  const sub = el('p', {
    className: 'ag1-judge-formula mono',
    text: `1,000 seeded runs (seed #${String(res.seed)}) · Median (P50): ${formatRupees(res.p50)} · Expected overrun: ${formatRupees(res.expectedOverrun)}`,
  });
  container.append(headline, sub, buildHistogramChart(res), buildRiskTable(res));
}

/**
 * Builds the Budget Risk Monte Carlo simulator tab panel.
 * @param plan Completed event plan.
 * @returns Panel element.
 */
export function buildBudgetRiskPanel(plan: FinalPlan): HTMLElement {
  const panel = el('div', { className: 'ag1-risk-panel' });
  let seed = INITIAL_SEED;
  const top = el('div', { className: 'ag1-risk-top' });
  const rerollBtn = el('button', {
    className: 'btn btn-secondary ag1-reroll-btn',
    text: '🎲 Re-roll 1,000 runs',
    attrs: { type: 'button' },
  });
  top.append(
    el('h3', { className: 'ag1-judge-title', text: 'Monte Carlo Budget Stress Test' }),
    rerollBtn,
  );
  const body = el('div', { className: 'ag1-risk-body', attrs: { 'aria-live': 'polite' } });
  renderRiskContent(body, runBudgetMonteCarlo(plan.budget, plan.input.budget, seed));

  rerollBtn.addEventListener('click', () => {
    seed += SEED_STEP;
    renderRiskContent(body, runBudgetMonteCarlo(plan.budget, plan.input.budget, seed));
  });

  panel.append(top, body);
  return panel;
}

/** Registered Budget Risk Results tab. */
export const BUDGET_RISK_TAB: ToolTab = {
  key: 'budget-risk',
  label: 'Budget risk',
  build: buildBudgetRiskPanel,
};
