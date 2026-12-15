/**
 * @module ui/ag2/cockpit
 * DOM renderer for the Results "Plan cockpit" KPI dashboard (`#results-cockpit`)
 * and conic-gradient budget donut with accessible table fallback.
 */
import type { FinalPlan } from '../../core/types';
import { el, setCssVar } from '../dom';
import { formatRupees } from '../format';
import {
  type CockpitEnv,
  type CockpitKpi,
  computeCockpitData,
  type DonutSlice,
} from './cockpit-data';

const COUNT_UP_MS = 420;

function openTargetTab(tabKey: string): void {
  const tabBtn = document.getElementById(`tab-${tabKey}`);
  if (!tabBtn) return;
  tabBtn.click();
  tabBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
}

function animateCountUp(node: HTMLElement, target: number, suffix: string): void {
  const prefersReduced =
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced || typeof requestAnimationFrame !== 'function' || target <= 0) {
    node.textContent = `${String(target)}${suffix}`;
    return;
  }
  const start = performance.now();
  const step = (now: number): void => {
    const t = Math.min(1, (now - start) / COUNT_UP_MS);
    const val = Math.round(target * (1 - (1 - t) * (1 - t)));
    node.textContent = `${String(val)}${suffix}`;
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function buildKpiTile(tile: CockpitKpi): HTMLElement {
  const btn = el('button', {
    className: `cockpit-tile cockpit-tile-${tile.id}`,
    attrs: { type: 'button', 'data-target-tab': tile.targetTab },
  });
  const head = el('div', { className: 'cockpit-tile-head' });
  head.append(el('span', { className: 'cockpit-tile-label', text: tile.label }));
  if (tile.badge) {
    head.append(el('span', { className: 'stamp stamp-approve cockpit-badge', text: tile.badge }));
  }
  const valueEl = el('span', { className: 'cockpit-tile-value mono', text: tile.valueText });
  if (tile.numericTarget !== undefined) {
    animateCountUp(valueEl, tile.numericTarget, tile.numericSuffix ?? '');
  }
  const sub = el('span', { className: 'cockpit-tile-sub', text: tile.subtext });
  btn.append(head, valueEl, sub);

  if (tile.barPct !== undefined) {
    const track = el('span', { className: 'cockpit-bar-track', attrs: { 'aria-hidden': 'true' } });
    const fill = el('span', { className: 'cockpit-bar-fill' });
    setCssVar(fill, '--kpi-pct', `${String(Math.max(0, Math.min(100, tile.barPct)))}%`);
    track.append(fill);
    btn.append(track);
  }
  if (tile.actionLabel) {
    btn.append(el('span', { className: 'cockpit-tile-cta', text: tile.actionLabel }));
  }
  if (tile.extraItems && tile.extraItems.length > 0) {
    const list = el('ul', { className: 'cockpit-mini-list' });
    for (const item of tile.extraItems) list.append(el('li', { text: item }));
    btn.append(list);
  }
  btn.addEventListener('click', () => {
    openTargetTab(tile.targetTab);
  });
  return btn;
}

function buildDonutCard(
  slices: readonly DonutSlice[],
  gradient: string,
  total: number,
): HTMLElement {
  const card = el('div', { className: 'cockpit-donut-card' });
  const heading = el('h3', { className: 'cockpit-donut-title', text: 'Budget split' });
  const visualRow = el('div', { className: 'cockpit-donut-row' });
  const ring = el('div', { className: 'cockpit-donut-ring', attrs: { 'aria-hidden': 'true' } });
  setCssVar(ring, '--donut-gradient', gradient);
  const center = el('span', { className: 'cockpit-donut-center mono', text: formatRupees(total) });
  ring.append(center);

  const table = el('table', {
    className: 'cockpit-donut-table',
    attrs: { 'aria-label': 'Budget split breakdown' },
  });
  const tbody = el('tbody');
  for (const slice of slices) {
    const tr = el('tr');
    const swatch = el('span', { className: 'cockpit-swatch', attrs: { 'aria-hidden': 'true' } });
    setCssVar(swatch, '--swatch-color', slice.color);
    const catTd = el('td', { className: 'cockpit-donut-cat' });
    catTd.append(swatch, document.createTextNode(slice.category));
    tr.append(
      catTd,
      el('td', { className: 'num mono', text: `${slice.pct.toFixed(0)}%` }),
      el('td', { className: 'num mono', text: formatRupees(slice.amount) }),
    );
    tbody.append(tr);
  }
  table.append(tbody);
  visualRow.append(ring, table);
  card.append(heading, visualRow);
  return card;
}

/**
 * Builds the Plan cockpit dashboard section (`#results-cockpit`) mounted above
 * the Results tab bar.
 * @param plan Finished event plan.
 * @param env Optional storage/climate overrides for unit tests.
 * @returns Cockpit section element.
 */
export function buildCockpitSection(plan: FinalPlan, env: CockpitEnv = {}): HTMLElement {
  const model = computeCockpitData(plan, env);
  const section = el('section', {
    className: 'cockpit-section',
    id: 'results-cockpit',
    attrs: { 'aria-labelledby': 'cockpit-heading' },
  });
  const heading = el('h3', {
    className: 'section-eyebrow',
    id: 'cockpit-heading',
    text: 'Plan cockpit — click any tile to jump to its tab',
    attrs: { tabindex: '-1' },
  });
  const grid = el('div', { className: 'cockpit-grid' });
  for (const tile of model.tiles) grid.append(buildKpiTile(tile));
  section.append(
    heading,
    grid,
    buildDonutCard(model.donutSlices, model.donutGradient, model.totalBudget),
  );
  return section;
}
