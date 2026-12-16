/**
 * @module ui/ag2/cockpit
 * DOM renderer for the Results "Plan cockpit" KPI dashboard (`#results-cockpit`),
 * IntersectionObserver viewport count-up animations, SVG health score ring
 * (first-draft -> final), and conic-gradient budget donut with table fallback.
 */
import type { FinalPlan } from '../../core/types';
import { buildRangoliDonut } from '../ag1/rangoli-donut';
import { buildUtsavIcon, type UtsavIconName } from '../ag3/icons';
import { el, setCssVar } from '../dom';
import { formatRupees } from '../format';
import {
  type CockpitEnv,
  type CockpitKpi,
  computeCockpitData,
  type DonutSlice,
} from './cockpit-data';

const COUNT_UP_MS = 460;
const SVG_NS = 'http://www.w3.org/2000/svg';
const RING_RADIUS = 17;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface PendingCounter {
  readonly node: HTMLElement;
  readonly from: number;
  readonly to: number;
  readonly suffix: string;
}

function openTargetTab(tabKey: string): void {
  const tabBtn = document.getElementById(`tab-${tabKey}`);
  if (!tabBtn) return;
  tabBtn.click();
  document
    .getElementById(`panel-${tabKey}`)
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function isReducedMotion(): boolean {
  return (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function runCounter(counter: PendingCounter): void {
  if (isReducedMotion() || typeof requestAnimationFrame !== 'function') {
    counter.node.textContent = `${String(counter.to)}${counter.suffix}`;
    return;
  }
  const start = performance.now();
  const step = (now: number): void => {
    const t = Math.min(1, (now - start) / COUNT_UP_MS);
    const eased = 1 - (1 - t) * (1 - t);
    const val = Math.round(counter.from + (counter.to - counter.from) * eased);
    counter.node.textContent = `${String(val)}${counter.suffix}`;
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function buildHealthRingSvg(fromScore: number, toScore: number): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'cockpit-health-ring');
  svg.setAttribute('viewBox', '0 0 44 44');
  svg.setAttribute('aria-hidden', 'true');
  const bg = document.createElementNS(SVG_NS, 'circle');
  bg.setAttribute('class', 'cockpit-ring-track');
  bg.setAttribute('cx', '22');
  bg.setAttribute('cy', '22');
  bg.setAttribute('r', String(RING_RADIUS));
  const fg = document.createElementNS(SVG_NS, 'circle');
  fg.setAttribute('class', 'cockpit-ring-fill');
  fg.setAttribute('cx', '22');
  fg.setAttribute('cy', '22');
  fg.setAttribute('r', String(RING_RADIUS));
  const fromOffset = RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(100, fromScore)) / 100);
  const toOffset = RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(100, toScore)) / 100);
  setCssVar(svg as unknown as HTMLElement, '--ring-circ', RING_CIRCUMFERENCE.toFixed(2));
  setCssVar(svg as unknown as HTMLElement, '--ring-from', fromOffset.toFixed(2));
  setCssVar(svg as unknown as HTMLElement, '--ring-to', toOffset.toFixed(2));
  svg.append(bg, fg);
  return svg;
}

const TILE_ICONS: Readonly<Record<string, UtsavIconName>> = {
  health: 'heart-pulse',
  'budget-odds': 'wallet',
  'rain-odds': 'cloud-rain',
  'date-clashes': 'calendar',
  permissions: 'shield',
  countdown: 'clock',
  guests: 'users',
  vendors: 'store',
};

function buildTileIconCircle(tileId: string): HTMLElement {
  const circle = el('span', {
    className: `cockpit-icon-circle cockpit-icon-${tileId}`,
    attrs: { 'aria-hidden': 'true' },
  });
  const iconName = TILE_ICONS[tileId] ?? 'sparkles';
  if (typeof document !== 'undefined' && typeof document.createElementNS === 'function') {
    circle.append(buildUtsavIcon(iconName, 'utsav-icon utsav-icon-sm'));
  }
  return circle;
}

function buildKpiTile(tile: CockpitKpi, counters: PendingCounter[]): HTMLElement {
  const btn = el('button', {
    className: `cockpit-tile cockpit-tile-${tile.id}`,
    attrs: { type: 'button', 'data-target-tab': tile.targetTab },
  });
  const head = el('div', { className: 'cockpit-tile-head' });
  const labelWrap = el('span', { className: 'cockpit-tile-title-wrap' });
  labelWrap.append(
    buildTileIconCircle(tile.id),
    el('span', { className: 'cockpit-tile-label', text: tile.label }),
  );
  head.append(labelWrap);
  if (tile.badge) {
    head.append(el('span', { className: 'stamp stamp-approve cockpit-badge', text: tile.badge }));
  }
  const valueRow = el('div', { className: 'cockpit-value-row' });
  if (tile.id === 'health' && tile.numericTarget !== undefined) {
    valueRow.append(buildHealthRingSvg(tile.numericStart ?? 0, tile.numericTarget));
  }
  const valueEl = el('span', { className: 'cockpit-tile-value', text: tile.valueText });
  if (tile.numericTarget !== undefined && tile.numericTarget > 0) {
    counters.push({
      node: valueEl,
      from: tile.numericStart ?? 0,
      to: tile.numericTarget,
      suffix: tile.numericSuffix ?? '',
    });
  }
  valueRow.append(valueEl);
  btn.append(head, valueRow, el('span', { className: 'cockpit-tile-sub', text: tile.subtext }));
  appendTileExtras(btn, tile);
  btn.addEventListener('click', () => {
    openTargetTab(tile.targetTab);
  });
  return btn;
}

function appendTileExtras(btn: HTMLElement, tile: CockpitKpi): void {
  if (tile.barPct !== undefined && tile.id !== 'health') {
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
}

function buildDonutTable(slices: readonly DonutSlice[]): HTMLTableElement {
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
  return table;
}

function buildDonutCard(
  plan: FinalPlan,
  slices: readonly DonutSlice[],
  gradient: string,
  total: number,
): HTMLElement {
  const card = el('div', { className: 'cockpit-donut-card' });
  const heading = el('h3', { className: 'cockpit-donut-title', text: 'Budget split' });
  if (typeof document !== 'undefined' && typeof document.createElementNS === 'function') {
    const rangoliHost = el('div', { className: 'cockpit-donut-ring cockpit-rangoli-host' });
    rangoliHost.append(buildRangoliDonut(plan));
    card.append(heading, rangoliHost);
    return card;
  }
  const visualRow = el('div', { className: 'cockpit-donut-row' });
  const ring = el('div', { className: 'cockpit-donut-ring', attrs: { 'aria-hidden': 'true' } });
  setCssVar(ring, '--donut-gradient', gradient);
  ring.append(el('span', { className: 'cockpit-donut-center mono', text: formatRupees(total) }));
  visualRow.append(ring, buildDonutTable(slices));
  card.append(heading, visualRow);
  return card;
}

function triggerWhenVisible(section: HTMLElement, onEnter: () => void): void {
  if (isReducedMotion() || typeof IntersectionObserver !== 'function') {
    section.classList.add('is-revealed');
    onEnter();
    return;
  }
  let fired = false;
  const observer = new IntersectionObserver(
    (entries) => {
      if (fired || !entries.some((e) => e.isIntersecting)) return;
      fired = true;
      observer.disconnect();
      section.classList.add('is-revealed');
      onEnter();
    },
    { threshold: 0.15 },
  );
  observer.observe(section);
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
  const counters: PendingCounter[] = [];
  for (const tile of model.tiles) grid.append(buildKpiTile(tile, counters));
  section.append(
    heading,
    grid,
    buildDonutCard(plan, model.donutSlices, model.donutGradient, model.totalBudget),
  );
  triggerWhenVisible(section, () => {
    for (const c of counters) runCounter(c);
  });
  return section;
}
