/**
 * @module core/ag1/rangoli-math
 * Pure geometry, colour-token mapping, compact rupee formatting, and market-band
 * status helpers for the Rangoli Budget interactive visualization.
 */
import type { BudgetLine, FinalPlan } from '../types';
import { checkBudgetAgainstMarket } from './market-rates';

const FULL_CIRCLE = Math.PI * 2;
const START_ANGLE = -Math.PI / 2;
const PETAL_GAP_RAD = 0.04;
const LAKH = 100_000;
const THOUSAND = 1_000;
const PERCENT = 100;

/** Market status band for a Rangoli petal. */
export type RangoliMarketStatus = 'within' | 'below' | 'above' | 'no-data';

/** Ordered Quiet Luxury tonal jewel palette (no rainbow, no blue/purple). */
export const RANGOLI_TOKENS: readonly string[] = [
  'var(--rani, #b0174f)',
  'color-mix(in srgb, var(--rani, #b0174f) 70%, var(--surface, #fffdf8))',
  'var(--gold, #b08d57)',
  'color-mix(in srgb, var(--gold, #b08d57) 60%, var(--surface, #fffdf8))',
  'color-mix(in srgb, var(--ink, #1e0f0a) 70%, var(--surface, #fffdf8))',
  'color-mix(in srgb, var(--mehendi, #4c7a12) 65%, var(--surface, #fffdf8))',
];

/** One computed petal segment of the Rangoli budget chart. */
export interface RangoliSegment {
  readonly index: number;
  readonly category: string;
  readonly amount: number;
  readonly pct: number;
  readonly startAngle: number;
  readonly endAngle: number;
  readonly color: string;
  readonly marketStatus: RangoliMarketStatus;
  readonly marketRangeShort: string | null;
  readonly detailText: string;
}

/** Formats an INR amount compactly for center-lotus display (e.g. ₹2.4L, ₹45k). */
export function formatCompactInr(amount: number): string {
  if (amount >= LAKH) {
    const lakhs = amount / LAKH;
    const text = Number.isInteger(lakhs) ? String(lakhs) : lakhs.toFixed(1).replace(/\.0$/, '');
    return `₹${text}L`;
  }
  if (amount >= THOUSAND) {
    return `₹${String(Math.round(amount / THOUSAND))}k`;
  }
  return `₹${String(Math.round(amount))}`;
}

/** Formats a low-high market range compactly (e.g. ₹1.8-2.6L). */
export function formatCompactRange(low: number, high: number): string {
  if (low >= LAKH && high >= LAKH) {
    const l = (low / LAKH).toFixed(1).replace(/\.0$/, '');
    const h = (high / LAKH).toFixed(1).replace(/\.0$/, '');
    return `₹${l}-${h}L`;
  }
  return `${formatCompactInr(low)}-${formatCompactInr(high).replace(/^₹/, '')}`;
}

/** Computes `[x, y]` coordinates on a circle around `(cx, cy)`. */
export function polarPoint(
  cx: number,
  cy: number,
  radius: number,
  angle: number,
): readonly [number, number] {
  return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
}

function insetArcSpan(
  startAngle: number,
  endAngle: number,
): { readonly a0: number; readonly a1: number; readonly largeArc: number } {
  const span = endAngle - startAngle;
  const inset = span > PETAL_GAP_RAD * 4 ? PETAL_GAP_RAD : 0;
  const a0 = startAngle + inset;
  const a1 = endAngle - inset;
  return { a0, a1, largeArc: a1 - a0 > Math.PI ? 1 : 0 };
}

/** Builds a pointed lotus-petal SVG path between `innerR` and `outerR`. */
export function buildPetalPath(opts: {
  readonly cx: number;
  readonly cy: number;
  readonly innerR: number;
  readonly outerR: number;
  readonly startAngle: number;
  readonly endAngle: number;
}): string {
  const { a0, a1, largeArc } = insetArcSpan(opts.startAngle, opts.endAngle);
  const mid = (a0 + a1) / 2;
  const [ix0, iy0] = polarPoint(opts.cx, opts.cy, opts.innerR, a0);
  const [ox0, oy0] = polarPoint(opts.cx, opts.cy, opts.outerR - 14, a0);
  const [tipX, tipY] = polarPoint(opts.cx, opts.cy, opts.outerR + 8, mid);
  const [ox1, oy1] = polarPoint(opts.cx, opts.cy, opts.outerR - 14, a1);
  const [ix1, iy1] = polarPoint(opts.cx, opts.cy, opts.innerR, a1);
  return [
    `M ${ix0.toFixed(1)} ${iy0.toFixed(1)}`,
    `L ${ox0.toFixed(1)} ${oy0.toFixed(1)}`,
    `Q ${tipX.toFixed(1)} ${tipY.toFixed(1)} ${ox1.toFixed(1)} ${oy1.toFixed(1)}`,
    `L ${ix1.toFixed(1)} ${iy1.toFixed(1)}`,
    `A ${String(opts.innerR)} ${String(opts.innerR)} 0 ${String(largeArc)} 0 ${ix0.toFixed(1)} ${iy0.toFixed(1)}`,
    'Z',
  ].join(' ');
}

/** Builds an outer dotted-ring arc SVG path for a category's market band. */
export function buildOuterArcPath(opts: {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  readonly startAngle: number;
  readonly endAngle: number;
}): string {
  const { a0, a1, largeArc } = insetArcSpan(opts.startAngle, opts.endAngle);
  const [x0, y0] = polarPoint(opts.cx, opts.cy, opts.radius, a0);
  const [x1, y1] = polarPoint(opts.cx, opts.cy, opts.radius, a1);
  return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${String(opts.radius)} ${String(opts.radius)} 0 ${String(largeArc)} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}

/**
 * Computes Rangoli petal segments, angles, Mela token colours, and market-rate
 * annotations for a budget split.
 */
export function buildRangoliSegments(
  plan: FinalPlan,
  lines: readonly BudgetLine[],
  formatAmount: (n: number) => string,
): readonly RangoliSegment[] {
  const total = lines.reduce((sum, l) => sum + Math.max(0, l.amount), 0);
  const safeTotal = total > 0 ? total : 1;
  const market = checkBudgetAgainstMarket({ ...plan, budget: lines });
  let angle = START_ANGLE;
  return lines.map((line, index) => {
    const share = Math.max(0, line.amount) / safeTotal;
    const sweep = share * FULL_CIRCLE;
    const startAngle = angle;
    const endAngle = angle + sweep;
    angle = endAngle;
    const pct = share * PERCENT;
    const mkt = market.lines[index];
    const marketStatus: RangoliMarketStatus = mkt?.status ?? 'no-data';
    const marketRangeShort =
      mkt?.scaledLow !== undefined && mkt.scaledHigh !== undefined
        ? formatCompactRange(mkt.scaledLow, mkt.scaledHigh)
        : null;
    const mktPart = marketRangeShort ? ` · market ${marketRangeShort}` : '';
    const detailText = `${line.category} ${formatAmount(line.amount)} · ${pct.toFixed(0)}%${mktPart}`;
    return {
      index,
      category: line.category,
      amount: line.amount,
      pct,
      startAngle,
      endAngle,
      color: RANGOLI_TOKENS[index % RANGOLI_TOKENS.length] ?? 'var(--rani)',
      marketStatus,
      marketRangeShort,
      detailText,
    };
  });
}
