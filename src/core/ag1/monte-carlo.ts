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
  readonly fixed: boolean;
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
      fixed: false,
      guestCorrelated: false,
      tip: 'Confirm overtime hourly fees and generator charges in writing.',
    },
  ],
  [
    ['decor', 'flower'],
    {
      spread: 0.25,
      fixed: false,
      guestCorrelated: false,
      tip: 'Fix seasonal flower substitutions so last-minute stem prices cannot spike.',
    },
  ],
  [
    ['entertainment', 'music', 'dj', 'av'],
    {
      spread: 0.15,
      fixed: false,
      guestCorrelated: false,
      tip: 'Bundle sound, lighting, and backup power into a single fixed quote.',
    },
  ],
  [
    ['transport', 'logistics'],
    {
      spread: 0.2,
      fixed: false,
      guestCorrelated: false,
      tip: 'Pre-book shuttles and set a hard pickup window to avoid waiting fees.',
    },
  ],
];

const DEFAULT_PROFILE: CategoryProfile = {
  spread: 0.3,
  fixed: false,
  guestCorrelated: false,
  tip: 'Cap miscellaneous spends with a written approval limit per vendor.',
};

function profileForCategory(category: string): CategoryProfile {
  const key = normaliseKey(category);
  if (key === normaliseKey(EVENT.contingencyCategory)) {
    return {
      spread: 0,
      fixed: true,
      guestCorrelated: false,
      tip: 'Keep contingency ring-fenced for surprises.',
    };
  }
  if (key === normaliseKey(EVENT.cateringCategory)) {
    return {
      spread: 0.18,
      fixed: false,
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

function computeTopRisks(
  lines: readonly BudgetLine[],
  profiles: readonly CategoryProfile[],
  sums: readonly number[],
  sumSq: readonly number[],
  runs: number,
): readonly RiskLineSummary[] {
  const variances = lines.map((line, i) => {
    const mean = (sums[i] ?? 0) / runs;
    const meanSq = (sumSq[i] ?? 0) / runs;
    const variance = Math.max(0, meanSq - mean * mean);
    return { line, profile: profiles[i], variance };
  });
  const totalVar = variances.reduce((acc, v) => acc + v.variance, 0);
  return variances
    .filter((v) => !v.profile?.fixed && v.line.amount > 0)
    .sort((a, b) => b.variance - a.variance)
    .slice(0, TOP_RISK_COUNT)
    .map((v) => ({
      category: v.line.category,
      planned: v.line.amount,
      stdDev: Math.round(Math.sqrt(v.variance)),
      varianceSharePct: totalVar > 0 ? Math.round((v.variance / totalVar) * PERCENT_SCALE) : 0,
      tip: v.profile?.tip ?? 'Get itemized written quotes before paying deposits.',
    }));
}

interface SimulationAccumulator {
  readonly totals: number[];
  readonly sums: number[];
  readonly sumSq: number[];
  readonly withinCount: number;
  readonly overrunSum: number;
}

function sampleLineCost(
  line: BudgetLine,
  prof: CategoryProfile,
  guestFactor: number,
  rng: () => number,
): number {
  if (prof.fixed || line.amount <= 0) return line.amount;
  const mult = sampleTriangular(
    rng(),
    1 - prof.spread * UNDER_SKEW_LOW,
    1,
    1 + prof.spread * OVERRUN_SKEW_HIGH,
  );
  return line.amount * mult * (prof.guestCorrelated ? guestFactor : 1);
}

function executeTrials(
  lines: readonly BudgetLine[],
  profiles: readonly CategoryProfile[],
  budget: number,
  options: { readonly seed: number; readonly runs: number },
): SimulationAccumulator {
  const rng = mulberry32(options.seed);
  const totals: number[] = [];
  const sums = lines.map(() => 0);
  const sumSq = lines.map(() => 0);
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
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const prof = profiles[i];
      if (!line || !prof) continue;
      const val = sampleLineCost(line, prof, guestFactor, rng);
      sums[i] = (sums[i] ?? 0) + val;
      sumSq[i] = (sumSq[i] ?? 0) + val * val;
      runTotal += val;
    }
    totals.push(runTotal);
    if (runTotal <= budget) withinCount += 1;
    else overrunSum += runTotal - budget;
  }
  return { totals, sums, sumSq, withinCount, overrunSum };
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
  const profiles = lines.map((l) => profileForCategory(l.category));
  const sim = executeTrials(lines, profiles, budget, { seed, runs });
  sim.totals.sort((a, b) => a - b);
  const minTotal = Math.round(sim.totals[0] ?? budget);
  const maxTotal = Math.round(sim.totals[sim.totals.length - 1] ?? budget);
  const p50 = Math.round(sim.totals[Math.floor(runs * 0.5)] ?? budget);
  const p90 = Math.round(sim.totals[Math.floor(runs * 0.9)] ?? budget);
  const span = Math.max(1, maxTotal - minTotal);
  const budgetLinePct = Math.max(
    0,
    Math.min(PERCENT_SCALE, ((budget - minTotal) / span) * PERCENT_SCALE),
  );
  return {
    seed,
    runs,
    budget,
    p50,
    p90,
    probWithinBudget: sim.withinCount / runs,
    expectedOverrun: Math.round(sim.overrunSum / runs),
    minTotal,
    maxTotal,
    budgetLinePct,
    histogram: buildHistogram(sim.totals, minTotal, maxTotal),
    topRiskLines: computeTopRisks(lines, profiles, sim.sums, sim.sumSq, runs),
  };
}
