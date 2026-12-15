/**
 * @module core/ag1/monte-carlo
 * Seeded Monte Carlo budget risk simulator (mulberry32, 1,000 runs) using
 * overrun-skewed triangular distributions per budget category with guest-count
 * correlation on Catering. Pure, deterministic, zero network calls.
 */
import { EVENT } from '../../config';
import { normaliseKey } from '../text-utils';
import type { BudgetLine } from '../types';

/** One histogram bin across the simulated total-cost distribution. */
export interface HistogramBin {
  readonly min: number;
  readonly max: number;
  readonly count: number;
  readonly heightPct: number;
}

/** One top risk-contributing budget category. */
export interface RiskLineSummary {
  readonly category: string;
  readonly planned: number;
  readonly stdDev: number;
  readonly varianceSharePct: number;
  readonly tip: string;
}

/** Output of a seeded 1,000-run Monte Carlo budget simulation. */
export interface MonteCarloResult {
  readonly seed: number;
  readonly runs: number;
  readonly budget: number;
  readonly p50: number;
  readonly p90: number;
  readonly probWithinBudget: number;
  readonly expectedOverrun: number;
  readonly minTotal: number;
  readonly maxTotal: number;
  readonly budgetLinePct: number;
  readonly histogram: readonly HistogramBin[];
  readonly topRiskLines: readonly RiskLineSummary[];
}

const DEFAULT_RUNS = 1_000;
const BIN_COUNT = 20;
const OVERRUN_SKEW_HIGH = 1.35;
const UNDER_SKEW_LOW = 0.75;
const GUEST_SHOCK_SPREAD = 0.1;
const TOP_RISK_COUNT = 3;
const PERCENT_SCALE = 100;

interface CategoryProfile {
  readonly spread: number;
  /** A reserve (contingency) is not spent by itself: it absorbs other lines' overruns. */
  readonly reserve: boolean;
  readonly guestCorrelated: boolean;
  readonly tip: string;
}

/**
 * Seeded 32-bit PRNG (mulberry32) producing uniform floats in `[0, 1)`.
 * @param seed Unsigned 32-bit integer seed.
 * @returns Stateful generator function.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const CATEGORY_PROFILES: readonly (readonly [readonly string[], CategoryProfile])[] = [
  [
    ['venue'],
    {
      spread: 0.1,
      reserve: false,
      guestCorrelated: false,
      tip: 'Confirm overtime hourly fees and generator charges in writing.',
    },
  ],
  [
    ['decor', 'flower'],
    {
      spread: 0.25,
      reserve: false,
      guestCorrelated: false,
      tip: 'Fix seasonal flower substitutions so last-minute stem prices cannot spike.',
    },
  ],
  [
    ['entertainment', 'music', 'dj', 'av'],
    {
      spread: 0.15,
      reserve: false,
      guestCorrelated: false,
      tip: 'Bundle sound, lighting, and backup power into a single fixed quote.',
    },
  ],
  [
    ['transport', 'logistics'],
    {
      spread: 0.2,
      reserve: false,
      guestCorrelated: false,
      tip: 'Pre-book shuttles and set a hard pickup window to avoid waiting fees.',
    },
  ],
];

const DEFAULT_PROFILE: CategoryProfile = {
  spread: 0.3,
  reserve: false,
  guestCorrelated: false,
  tip: 'Cap miscellaneous spends with a written approval limit per vendor.',
};

function profileForCategory(category: string): CategoryProfile {
  const key = normaliseKey(category);
  if (key === normaliseKey(EVENT.contingencyCategory)) {
    return {
      spread: 0,
      reserve: true,
      guestCorrelated: false,
      tip: 'Keep contingency ring-fenced for surprises.',
    };
  }
  if (key === normaliseKey(EVENT.cateringCategory)) {
    return {
      spread: 0.18,
      reserve: false,
      guestCorrelated: true,
      tip: 'Lock per-plate rates and a 72-hour final RSVP cutoff to cap food overruns.',
    };
  }
  const hit = CATEGORY_PROFILES.find(([keys]) => keys.some((k) => key.includes(k)));
  return hit ? hit[1] : DEFAULT_PROFILE;
}

function sampleTriangular(u: number, low: number, mode: number, high: number): number {
  const f = (mode - low) / (high - low);
  if (u < f) return low + Math.sqrt(u * (high - low) * (mode - low));
  return high - Math.sqrt((1 - u) * (high - low) * (high - mode));
}

function buildHistogram(
  totals: readonly number[],
  minTotal: number,
  maxTotal: number,
): readonly HistogramBin[] {
  const span = Math.max(1, maxTotal - minTotal);
  const step = span / BIN_COUNT;
  const counts = Array.from({ length: BIN_COUNT }, () => 0);
  for (const total of totals) {
    const idx = Math.min(BIN_COUNT - 1, Math.floor((total - minTotal) / step));
    counts[idx] = (counts[idx] ?? 0) + 1;
  }
  const maxCount = Math.max(1, ...counts);
  return counts.map((count, i) => ({
    min: Math.round(minTotal + i * step),
    max: Math.round(minTotal + (i + 1) * step),
    count,
    heightPct: Math.round((count / maxCount) * PERCENT_SCALE),
  }));
}

interface TrialEntry {
  readonly line: BudgetLine;
  readonly profile: CategoryProfile;
  sum: number;
  sumSq: number;
}

function sampleLineCost(
  line: BudgetLine,
  prof: CategoryProfile,
  guestFactor: number,
  rng: () => number,
): number {
  if (prof.reserve) return 0;
  if (line.amount <= 0) return line.amount;
  const mult = sampleTriangular(
    rng(),
    1 - prof.spread * UNDER_SKEW_LOW,
    1,
    1 + prof.spread * OVERRUN_SKEW_HIGH,
  );
  return line.amount * mult * (prof.guestCorrelated ? guestFactor : 1);
}

function executeTrials(
  entries: readonly TrialEntry[],
  budget: number,
  options: { readonly seed: number; readonly runs: number },
): { readonly totals: number[]; readonly withinCount: number; readonly overrunSum: number } {
  const rng = mulberry32(options.seed);
  const totals: number[] = [];
  let withinCount = 0;
  let overrunSum = 0;
  for (let r = 0; r < options.runs; r += 1) {
    const guestFactor = sampleTriangular(
      rng(),
      1 - GUEST_SHOCK_SPREAD,
      1,
      1 + GUEST_SHOCK_SPREAD * 1.4,
    );
    let runTotal = 0;
    for (const entry of entries) {
      const val = sampleLineCost(entry.line, entry.profile, guestFactor, rng);
      entry.sum += val;
      entry.sumSq += val * val;
      runTotal += val;
    }
    totals.push(runTotal);
    if (runTotal <= budget) withinCount += 1;
    else overrunSum += runTotal - budget;
  }
  return { totals, withinCount, overrunSum };
}

function computeTopRisksFromEntries(
  entries: readonly TrialEntry[],
  runs: number,
): readonly RiskLineSummary[] {
  const safeRuns = Math.max(1, runs);
  const variances = entries.map((entry) => {
    const mean = entry.sum / safeRuns;
    const meanSq = entry.sumSq / safeRuns;
    return { entry, variance: Math.max(0, meanSq - mean * mean) };
  });
  const totalVar = variances.reduce((acc, v) => acc + v.variance, 0);
  return variances
    .filter((v) => !v.entry.profile.reserve && v.entry.line.amount > 0)
    .sort((a, b) => b.variance - a.variance)
    .slice(0, TOP_RISK_COUNT)
    .map((v) => ({
      category: v.entry.line.category,
      planned: v.entry.line.amount,
      stdDev: Math.round(Math.sqrt(v.variance)),
      varianceSharePct: totalVar > 0 ? Math.round((v.variance / totalVar) * PERCENT_SCALE) : 0,
      tip: v.entry.profile.tip,
    }));
}

/**
 * Runs a deterministic seeded Monte Carlo simulation on a plan's budget lines.
 * @param lines Planned budget lines.
 * @param budget Target total budget in whole rupees.
 * @param seed Unsigned 32-bit PRNG seed (default `202612`).
 * @param runs Number of simulation trials (default `1000`).
 * @returns Percentiles, within-budget probability, overrun, histogram, and top 3 risk lines.
 */
export function runBudgetMonteCarlo(
  lines: readonly BudgetLine[],
  budget: number,
  seed = 202_612,
  runs = DEFAULT_RUNS,
): MonteCarloResult {
  const entries: TrialEntry[] = lines.map((line) => ({
    line,
    profile: profileForCategory(line.category),
    sum: 0,
    sumSq: 0,
  }));
  const sim = executeTrials(entries, budget, { seed, runs });
  sim.totals.sort((a, b) => a - b);
  const minTotal = Math.round(sim.totals.at(0) ?? budget);
  const maxTotal = Math.round(sim.totals.at(-1) ?? budget);
  const p50 = Math.round(sim.totals.at(Math.floor(runs * 0.5)) ?? budget);
  const p90 = Math.round(sim.totals.at(Math.floor(runs * 0.9)) ?? budget);
  const span = Math.max(1, maxTotal - minTotal);
  const safeRuns = Math.max(1, runs);
  return {
    seed,
    runs,
    budget,
    p50,
    p90,
    probWithinBudget: sim.withinCount / safeRuns,
    expectedOverrun: Math.round(sim.overrunSum / safeRuns),
    minTotal,
    maxTotal,
    budgetLinePct: Math.max(
      0,
      Math.min(PERCENT_SCALE, ((budget - minTotal) / span) * PERCENT_SCALE),
    ),
    histogram: buildHistogram(sim.totals, minTotal, maxTotal),
    topRiskLines: computeTopRisksFromEntries(entries, runs),
  };
}
