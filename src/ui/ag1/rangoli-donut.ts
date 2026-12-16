/**
 * @module ui/ag1/rangoli-donut
 * R1: Signature Rangoli Budget stage card with gold-dotted petals, market-range
 * outer ring, interactive center lotus, keyboard-navigable legend, budget-table
 * row highlight, and Solo vs Trio morph.
 */
import {
  buildOuterArcPath,
  buildPetalPath,
  buildRangoliSegments,
  type RangoliSegment,
} from '../../core/ag1/rangoli-math';
import type { BudgetLine, FinalPlan } from '../../core/types';
import type { SoloResponse } from '../../lib/ag1/solo-schemas';
import { clear, el, setCssVar } from '../dom';
import { buildRangoliMandala } from '../festive';
import { formatRupees, hashEventInput } from '../format';

const SVG_NS = 'http://www.w3.org/2000/svg';
const VIEWBOX_SIZE = 320;
const CENTER = 160;
const INNER_R = 66;
const OUTER_R = 132;
const MARKET_R = 146;
const BLOOM_TOTAL_MS = 900;

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K): SVGElementTagNameMap[K] {
  return document.createElementNS(SVG_NS, tag);
}

function readSoloLines(plan: FinalPlan): readonly BudgetLine[] | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(`encore:solo:${hashEventInput(plan.input)}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SoloResponse>;
    return Array.isArray(parsed.budget) && parsed.budget.length > 0 ? parsed.budget : null;
  } catch {
    return null;
  }
}

function walkHighlightRows(node: Element, category: string | null): void {
  if (node.tagName === 'TR') {
    const rowCat = node.getAttribute('data-budget-category');
    if (rowCat !== null) {
      node.classList.toggle('is-highlighted', category !== null && rowCat === category);
    }
  }
  for (const child of Array.from(node.children)) {
    walkHighlightRows(child, category);
  }
}

function highlightBudgetRow(stage: HTMLElement, category: string | null): void {
  const host = stage.parentElement;
  if (!host) return;
  walkHighlightRows(host, category);
}

function appendMarketArc(svg: SVGSVGElement, seg: RangoliSegment): void {
  const goldTrack = svgEl('path');
  goldTrack.setAttribute(
    'd',
    buildOuterArcPath({
      cx: CENTER,
      cy: CENTER,
      radius: MARKET_R,
      startAngle: seg.startAngle,
      endAngle: seg.endAngle,
    }),
  );
  goldTrack.setAttribute('class', 'ag1-rangoli-market-gold');
  svg.append(goldTrack);
  if (seg.marketStatus === 'no-data') return;
  const mid = (seg.startAngle + seg.endAngle) / 2;
  const tick = svgEl('path');
  tick.setAttribute(
    'd',
    buildOuterArcPath({
      cx: CENTER,
      cy: CENTER,
      radius: MARKET_R,
      startAngle: mid - 0.04,
      endAngle: mid + 0.04,
    }),
  );
  tick.setAttribute('class', `ag1-rangoli-market-arc ag1-arc-${seg.marketStatus}`);
  svg.append(tick);
}

function appendPetalGroup(opts: {
  readonly svg: SVGSVGElement;
  readonly seg: RangoliSegment;
  readonly count: number;
  readonly onFocus: (seg: RangoliSegment) => void;
  readonly onBlur: () => void;
}): SVGPathElement | null {
  if (opts.seg.endAngle - opts.seg.startAngle <= 0.01) return null;
  appendMarketArc(opts.svg, opts.seg);
  const petal = svgEl('path');
  petal.setAttribute(
    'd',
    buildPetalPath({
      cx: CENTER,
      cy: CENTER,
      innerR: INNER_R,
      outerR: OUTER_R,
      startAngle: opts.seg.startAngle,
      endAngle: opts.seg.endAngle,
    }),
  );
  petal.setAttribute('fill', opts.seg.color);
  petal.setAttribute('class', `ag1-rangoli-petal ag1-petal-${opts.seg.marketStatus}`);
  const delayMs = Math.round((opts.seg.index / Math.max(1, opts.count)) * BLOOM_TOTAL_MS);
  setCssVar(petal as unknown as HTMLElement, '--petal-delay', `${String(delayMs)}ms`);
  const title = svgEl('title');
  title.textContent = opts.seg.detailText;
  petal.append(title);
  petal.addEventListener('mouseenter', () => {
    opts.onFocus(opts.seg);
  });
  petal.addEventListener('mouseleave', () => {
    opts.onBlur();
  });
  petal.addEventListener('click', () => {
    opts.onFocus(opts.seg);
  });
  opts.svg.append(petal);
  return petal;
}

function bindLegendEvents(opts: {
  readonly btn: HTMLButtonElement;
  readonly seg: RangoliSegment;
  readonly onSelect: (seg: RangoliSegment) => void;
  readonly onClear: () => void;
  readonly onArrow: (idx: number, delta: number) => void;
}): void {
  opts.btn.addEventListener('mouseenter', () => {
    opts.onSelect(opts.seg);
  });
  opts.btn.addEventListener('focus', () => {
    opts.onSelect(opts.seg);
  });
  opts.btn.addEventListener('mouseleave', () => {
    opts.onClear();
  });
  opts.btn.addEventListener('blur', () => {
    opts.onClear();
  });
  opts.btn.addEventListener('click', () => {
    opts.onSelect(opts.seg);
  });
  opts.btn.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowRight') {
      ev.preventDefault();
      opts.onArrow(opts.seg.index, 1);
    } else if (ev.key === 'ArrowUp' || ev.key === 'ArrowLeft') {
      ev.preventDefault();
      opts.onArrow(opts.seg.index, -1);
    }
  });
}

function buildLegendButton(opts: {
  readonly seg: RangoliSegment;
  readonly onSelect: (seg: RangoliSegment) => void;
  readonly onClear: () => void;
  readonly onArrow: (idx: number, delta: number) => void;
}): { readonly li: HTMLElement; readonly btn: HTMLButtonElement } {
  const li = el('li', { className: 'ag1-rangoli-legend-item' });
  const btn = el('button', {
    className: 'ag1-rangoli-legend-btn',
    attrs: { type: 'button', 'aria-pressed': 'false' },
  });
  const swatch = el('span', { className: 'ag1-rangoli-swatch', attrs: { 'aria-hidden': 'true' } });
  setCssVar(swatch, '--swatch-color', opts.seg.color);
  btn.append(
    swatch,
    el('span', { className: 'ag1-rangoli-cat', text: opts.seg.category }),
    el('span', {
      className: 'ag1-rangoli-amt mono',
      text: `${formatRupees(opts.seg.amount)} (${opts.seg.pct.toFixed(0)}%)`,
    }),
  );
  if (opts.seg.marketStatus === 'below') {
    btn.append(el('span', { className: 'ag1-rangoli-below-flag', text: 'below market' }));
  }
  bindLegendEvents({ ...opts, btn });
  li.append(btn);
  return { li, btn };
}

function appendCoreCircle(svg: SVGSVGElement): void {
  const core = svgEl('circle');
  core.setAttribute('cx', String(CENTER));
  core.setAttribute('cy', String(CENTER));
  core.setAttribute('r', String(INNER_R - 4));
  core.setAttribute('class', 'ag1-rangoli-core');
  svg.append(core);
}

function createCenterHandlers(opts: {
  readonly stage: HTMLElement;
  readonly centerKicker: HTMLElement;
  readonly centerMain: HTMLElement;
  readonly total: number;
  readonly petals: (SVGPathElement | null)[];
  readonly buttons: HTMLButtonElement[];
}): { readonly resetCenter: () => void; readonly selectSegment: (seg: RangoliSegment) => void } {
  const resetCenter = (): void => {
    opts.centerKicker.textContent = 'Total budget';
    opts.centerMain.textContent = formatRupees(opts.total);
    opts.petals.forEach((p) => p?.classList.remove('is-active'));
    opts.buttons.forEach((b) => {
      b.classList.remove('is-active');
      b.setAttribute('aria-pressed', 'false');
    });
    highlightBudgetRow(opts.stage, null);
  };
  const selectSegment = (seg: RangoliSegment): void => {
    opts.centerKicker.textContent = seg.category;
    opts.centerMain.textContent = seg.detailText;
    opts.petals.forEach((p, i) => p?.classList.toggle('is-active', i === seg.index));
    opts.buttons.forEach((b, i) => {
      const active = i === seg.index;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    highlightBudgetRow(opts.stage, seg.category);
  };
  return { resetCenter, selectSegment };
}

interface SplitOpts {
  readonly stage: HTMLElement;
  readonly svg: SVGSVGElement;
  readonly centerKicker: HTMLElement;
  readonly centerMain: HTMLElement;
  readonly legend: HTMLElement;
  readonly plan: FinalPlan;
  readonly lines: readonly BudgetLine[];
}

function renderSplitView(opts: SplitOpts): void {
  while (opts.svg.firstChild) opts.svg.removeChild(opts.svg.firstChild);
  clear(opts.legend);
  const total = opts.lines.reduce((sum, l) => sum + Math.max(0, l.amount), 0);
  const segments = buildRangoliSegments(opts.plan, opts.lines, formatRupees);
  const summary = segments.map((s) => s.detailText).join('; ');
  opts.svg.setAttribute(
    'aria-label',
    `Budget rangoli split totaling ${formatRupees(total)}. ${summary}`,
  );
  const petals: (SVGPathElement | null)[] = [];
  const buttons: HTMLButtonElement[] = [];
  const { resetCenter, selectSegment } = createCenterHandlers({ ...opts, total, petals, buttons });
  for (const seg of segments) {
    petals.push(
      appendPetalGroup({
        svg: opts.svg,
        seg,
        count: segments.length,
        onFocus: selectSegment,
        onBlur: resetCenter,
      }),
    );
    const { li, btn } = buildLegendButton({
      seg,
      onSelect: selectSegment,
      onClear: resetCenter,
      onArrow: (idx, delta) => {
        buttons[(idx + delta + buttons.length) % buttons.length]?.focus();
      },
    });
    buttons.push(btn);
    opts.legend.append(li);
  }
  appendCoreCircle(opts.svg);
  resetCenter();
}

function buildModeToggle(onTrio: () => void, onSolo: () => void): HTMLElement {
  const toggle = el('div', { className: 'ag1-rangoli-toggle', attrs: { role: 'group' } });
  const trioBtn = el('button', {
    className: 'ag1-rangoli-mode-btn is-active',
    text: 'Encore Trio',
    attrs: { type: 'button', 'aria-pressed': 'true' },
  });
  const soloBtn = el('button', {
    className: 'ag1-rangoli-mode-btn',
    text: 'Solo AI draft',
    attrs: { type: 'button', 'aria-pressed': 'false' },
  });
  const setMode = (active: HTMLButtonElement, inactive: HTMLButtonElement): void => {
    active.classList.add('is-active');
    active.setAttribute('aria-pressed', 'true');
    inactive.classList.remove('is-active');
    inactive.setAttribute('aria-pressed', 'false');
  };
  trioBtn.addEventListener('click', () => {
    setMode(trioBtn, soloBtn);
    onTrio();
  });
  soloBtn.addEventListener('click', () => {
    setMode(soloBtn, trioBtn);
    onSolo();
  });
  toggle.append(trioBtn, soloBtn);
  return toggle;
}

function buildDialDom(): {
  readonly dial: HTMLElement;
  readonly svg: SVGSVGElement;
  readonly centerKicker: HTMLElement;
  readonly centerMain: HTMLElement;
} {
  const dial = el('div', { className: 'ag1-rangoli-dial' });
  const svg = svgEl('svg');
  svg.setAttribute('viewBox', `0 0 ${String(VIEWBOX_SIZE)} ${String(VIEWBOX_SIZE)}`);
  svg.setAttribute('class', 'ag1-rangoli-svg');
  svg.setAttribute('role', 'img');
  const mandala = buildRangoliMandala('ag1-rangoli-mandala');
  mandala.setAttribute('aria-hidden', 'true');
  const center = el('div', { className: 'ag1-rangoli-center' });
  const centerKicker = el('span', { className: 'ag1-rangoli-kicker', text: 'Total budget' });
  const centerMain = el('strong', { className: 'ag1-poster-num ag1-rangoli-total' });
  center.append(centerKicker, centerMain);
  dial.append(mandala, svg, center);
  return { dial, svg, centerKicker, centerMain };
}

/**
 * Builds the interactive Rangoli Budget stage card for the Budget tab and Cockpit.
 * @param plan Finished event plan.
 * @returns Rangoli stage element with petal SVG, center lotus, legend, and optional Solo/Trio morph.
 */
export function buildRangoliDonut(plan: FinalPlan): HTMLElement {
  const stage = el('section', {
    className: 'ag1-rangoli-stage',
    attrs: { 'aria-label': 'Rangoli budget breakdown' },
  });
  const grid = el('div', { className: 'ag1-rangoli-grid' });
  const { dial, svg, centerKicker, centerMain } = buildDialDom();
  const legend = el('ul', {
    className: 'ag1-rangoli-legend',
    attrs: { 'aria-label': 'Budget categories' },
  });
  grid.append(dial, legend);
  const render = (lines: readonly BudgetLine[]): void => {
    renderSplitView({ stage, svg, centerKicker, centerMain, legend, plan, lines });
  };
  const soloLines = readSoloLines(plan);
  if (soloLines) {
    stage.append(
      buildModeToggle(
        () => {
          render(plan.budget);
        },
        () => {
          render(soloLines);
        },
      ),
    );
  }
  stage.append(grid);
  render(plan.budget);
  return stage;
}
