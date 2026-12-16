/**
 * @module ui/ag1/rangoli-donut
 * B3: Rangoli petal donut visualization of the budget split, exported for both
 * the Budget tab and AG3's cockpit card.
 */
import type { BudgetLine, FinalPlan } from '../../core/types';
import { el } from '../dom';
import { formatRupees } from '../format';

const SVG_NS = 'http://www.w3.org/2000/svg';
const VIEWBOX_SIZE = 240;
const CENTER = 120;
const INNER_RADIUS = 52;
const OUTER_RADIUS = 104;
const PETAL_INSET_RAD = 0.045;
const FULL_CIRCLE = Math.PI * 2;
const START_ANGLE = -Math.PI / 2;

const PETAL_COLORS = [
  'var(--rani, #be185d)',
  'var(--marigold, #f59e0b)',
  'var(--peacock, #0b6b74)',
  'var(--mehendi, #346a1a)',
  'var(--gold, #c9971c)',
] as const;

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K): SVGElementTagNameMap[K] {
  return document.createElementNS(SVG_NS, tag);
}

function polarPoint(radius: number, angle: number): readonly [number, number] {
  return [CENTER + radius * Math.cos(angle), CENTER + radius * Math.sin(angle)];
}

function buildPetalPath(startAngle: number, endAngle: number): string {
  const span = endAngle - startAngle;
  const inset = span > PETAL_INSET_RAD * 4 ? PETAL_INSET_RAD : 0;
  const a0 = startAngle + inset;
  const a1 = endAngle - inset;
  const mid = (a0 + a1) / 2;
  const [ix0, iy0] = polarPoint(INNER_RADIUS, a0);
  const [ox0, oy0] = polarPoint(OUTER_RADIUS - 10, a0);
  const [tipX, tipY] = polarPoint(OUTER_RADIUS + 6, mid);
  const [ox1, oy1] = polarPoint(OUTER_RADIUS - 10, a1);
  const [ix1, iy1] = polarPoint(INNER_RADIUS, a1);
  const largeArc = a1 - a0 > Math.PI ? 1 : 0;
  return [
    `M ${ix0.toFixed(1)} ${iy0.toFixed(1)}`,
    `L ${ox0.toFixed(1)} ${oy0.toFixed(1)}`,
    `Q ${tipX.toFixed(1)} ${tipY.toFixed(1)} ${ox1.toFixed(1)} ${oy1.toFixed(1)}`,
    `L ${ix1.toFixed(1)} ${iy1.toFixed(1)}`,
    `A ${String(INNER_RADIUS)} ${String(INNER_RADIUS)} 0 ${String(largeArc)} 0 ${ix0.toFixed(1)} ${iy0.toFixed(1)}`,
    'Z',
  ].join(' ');
}

function buildDonutSvg(lines: readonly BudgetLine[], total: number): SVGSVGElement {
  const svg = svgEl('svg');
  svg.setAttribute('viewBox', `0 0 ${String(VIEWBOX_SIZE)} ${String(VIEWBOX_SIZE)}`);
  svg.setAttribute('class', 'ag1-rangoli-svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Budget rangoli split totaling ${formatRupees(total)}`);

  const safeTotal = total > 0 ? total : 1;
  let angle = START_ANGLE;
  lines.forEach((line, idx) => {
    const share = Math.max(0, line.amount) / safeTotal;
    const sweep = share * FULL_CIRCLE;
    if (sweep <= 0.01) return;
    const petal = svgEl('path');
    petal.setAttribute('d', buildPetalPath(angle, angle + sweep));
    petal.setAttribute('fill', PETAL_COLORS[idx % PETAL_COLORS.length] ?? PETAL_COLORS[0]);
    petal.setAttribute('class', 'ag1-rangoli-petal');
    const title = svgEl('title');
    title.textContent = `${line.category}: ${formatRupees(line.amount)} (${(share * 100).toFixed(1)}%)`;
    petal.append(title);
    svg.append(petal);
    angle += sweep;
  });

  const ring = svgEl('circle');
  ring.setAttribute('cx', String(CENTER));
  ring.setAttribute('cy', String(CENTER));
  ring.setAttribute('r', String(INNER_RADIUS - 4));
  ring.setAttribute('class', 'ag1-rangoli-core');
  svg.append(ring);
  return svg;
}

function buildLegend(lines: readonly BudgetLine[], total: number): HTMLElement {
  const list = el('ul', {
    className: 'ag1-rangoli-legend',
    attrs: { 'aria-label': 'Budget split legend' },
  });
  const safeTotal = total > 0 ? total : 1;
  lines.forEach((line, idx) => {
    const pct = ((line.amount / safeTotal) * 100).toFixed(1);
    const li = el('li', { className: 'ag1-rangoli-legend-row' });
    const swatch = el('span', {
      className: `ag1-rangoli-swatch ag1-rangoli-swatch-${String(idx % PETAL_COLORS.length)}`,
      attrs: { 'aria-hidden': 'true' },
    });
    li.append(
      swatch,
      el('span', { className: 'ag1-rangoli-cat', text: line.category }),
      el('span', {
        className: 'ag1-rangoli-amt mono',
        text: `${formatRupees(line.amount)} (${pct}%)`,
      }),
    );
    list.append(li);
  });
  return list;
}

/**
 * Builds a Rangoli petal donut visualization of the plan's budget split.
 * Exported for both the Budget tab and AG3's cockpit card.
 * @param plan Finished event plan.
 * @returns Rangoli donut card with center poster total and tabular legend.
 */
export function buildRangoliDonut(plan: FinalPlan): HTMLElement {
  const total = plan.budget.reduce((sum, item) => sum + item.amount, 0);
  const card = el('section', {
    className: 'ag1-rangoli-card',
    attrs: { 'aria-label': 'Budget split rangoli' },
  });
  const dial = el('div', { className: 'ag1-rangoli-dial' });
  const center = el('div', { className: 'ag1-rangoli-center' });
  center.append(
    el('span', { className: 'ag1-rangoli-kicker', text: 'Total' }),
    el('strong', { className: 'ag1-poster-num ag1-rangoli-total', text: formatRupees(total) }),
  );
  dial.append(buildDonutSvg(plan.budget, total), center);
  card.append(dial, buildLegend(plan.budget, total));
  return card;
}
