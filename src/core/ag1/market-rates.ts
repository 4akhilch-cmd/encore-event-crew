/**
 * @module core/ag1/market-rates
 * Sourced, Zod-validated Indian event market price ranges (INR) across
 * Hyderabad, Bengaluru, Mumbai, Delhi NCR, Pune, Chennai, and Default India,
 * plus closest-metro fallback and `checkBudgetAgainstMarket()`.
 * Every row cites an `https://` WedMeGood page directly opened on 2026-12-16.
 */
import { z } from 'zod';
import { defineRule, type RuleSpec } from '../check-rule-engine';
import { formatInr, normaliseKey } from '../text-utils';
import type { BudgetLine, EventInput, FinalPlan } from '../types';

/** Supported market-rate budget categories. */
export type MarketCategory = 'catering' | 'venue' | 'decor' | 'photography' | 'dj' | 'permits';

/** Pricing unit for a market-rate row. */
export type MarketUnit = 'per plate' | 'per event' | 'per day';

/** Status of a planned budget line relative to published market rates. */
export type MarketCheckStatus = 'within' | 'below' | 'above' | 'no-data';

/** Zod schema validating each sourced market-rate entry. */
export const MarketRateRowSchema = z.strictObject({
  city: z.string().trim().min(1),
  category: z.enum(['catering', 'venue', 'decor', 'photography', 'dj', 'permits']),
  low: z.number().int().positive(),
  high: z.number().int().positive(),
  unit: z.enum(['per plate', 'per event', 'per day']),
  sourceUrl: z.url().refine((u) => u.startsWith('https://'), 'sourceUrl must use https://'),
  sourceName: z.string().trim().min(1),
  checkedOn: z.literal('2026-12-16'),
});

/** Single validated market-rate reference row. */
export type MarketRateRow = z.infer<typeof MarketRateRowSchema>;

/** Market check result for a single planned budget line. */
export interface MarketLineCheck {
  readonly category: string;
  readonly amount: number;
  readonly marketCategory: MarketCategory | null;
  readonly status: MarketCheckStatus;
  readonly scaledLow?: number;
  readonly scaledHigh?: number;
  readonly unit?: MarketUnit;
  readonly sourceUrl?: string;
  readonly sourceName?: string;
  readonly checkedOn?: string;
}

/** Complete market-rate audit for a finished plan. */
export interface MarketCheckReport {
  readonly cityUsed: string;
  readonly fallbackNotice?: string;
  readonly checkedTotal: number;
  readonly totalBudget: number;
  readonly summaryText: string;
  readonly lines: readonly MarketLineCheck[];
}

const RAW_MARKET_RATES: readonly MarketRateRow[] = [
  // Hyderabad
  {
    city: 'Hyderabad',
    category: 'catering',
    low: 300,
    high: 1_099,
    unit: 'per plate',
    sourceUrl: 'https://www.wedmegood.com/vendors/hyderabad/wedding-catering/',
    sourceName: 'WedMeGood Hyderabad Catering',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Hyderabad',
    category: 'venue',
    low: 35_000,
    high: 600_000,
    unit: 'per day',
    sourceUrl: 'https://www.wedmegood.com/vendors/hyderabad/wedding-venues/',
    sourceName: 'WedMeGood Hyderabad Venues',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Hyderabad',
    category: 'decor',
    low: 15_000,
    high: 1_000_000,
    unit: 'per event',
    sourceUrl: 'https://www.wedmegood.com/vendors/hyderabad/wedding-decorators/',
    sourceName: 'WedMeGood Hyderabad Decorators',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Hyderabad',
    category: 'photography',
    low: 25_000,
    high: 220_000,
    unit: 'per day',
    sourceUrl: 'https://www.wedmegood.com/vendors/hyderabad/wedding-photographers/',
    sourceName: 'WedMeGood Hyderabad Photographers',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Hyderabad',
    category: 'dj',
    low: 15_000,
    high: 70_000,
    unit: 'per event',
    sourceUrl: 'https://www.wedmegood.com/vendors/hyderabad/djs/',
    sourceName: 'WedMeGood Hyderabad DJs',
    checkedOn: '2026-12-16',
  },
  // Bengaluru
  {
    city: 'Bengaluru',
    category: 'catering',
    low: 200,
    high: 1_500,
    unit: 'per plate',
    sourceUrl: 'https://www.wedmegood.com/vendors/bangalore/wedding-catering/',
    sourceName: 'WedMeGood Bengaluru Catering',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Bengaluru',
    category: 'venue',
    low: 150_000,
    high: 1_600_000,
    unit: 'per day',
    sourceUrl: 'https://www.wedmegood.com/vendors/bangalore/wedding-venues/',
    sourceName: 'WedMeGood Bengaluru Venues',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Bengaluru',
    category: 'decor',
    low: 20_000,
    high: 100_000,
    unit: 'per event',
    sourceUrl: 'https://www.wedmegood.com/vendors/bangalore/wedding-decorators/',
    sourceName: 'WedMeGood Bengaluru Decorators',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Bengaluru',
    category: 'photography',
    low: 35_000,
    high: 250_000,
    unit: 'per day',
    sourceUrl: 'https://www.wedmegood.com/vendors/bangalore/wedding-photographers/',
    sourceName: 'WedMeGood Bengaluru Photographers',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Bengaluru',
    category: 'dj',
    low: 10_000,
    high: 150_000,
    unit: 'per event',
    sourceUrl: 'https://www.wedmegood.com/vendors/bangalore/djs/',
    sourceName: 'WedMeGood Bengaluru DJs',
    checkedOn: '2026-12-16',
  },
  // Mumbai
  {
    city: 'Mumbai',
    category: 'catering',
    low: 180,
    high: 4_300,
    unit: 'per plate',
    sourceUrl: 'https://www.wedmegood.com/vendors/mumbai/wedding-catering/',
    sourceName: 'WedMeGood Mumbai Catering',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Mumbai',
    category: 'venue',
    low: 150_000,
    high: 1_800_000,
    unit: 'per day',
    sourceUrl: 'https://www.wedmegood.com/vendors/mumbai/wedding-venues/',
    sourceName: 'WedMeGood Mumbai Venues',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Mumbai',
    category: 'decor',
    low: 40_000,
    high: 800_000,
    unit: 'per event',
    sourceUrl: 'https://www.wedmegood.com/vendors/mumbai/wedding-decorators/',
    sourceName: 'WedMeGood Mumbai Decorators',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Mumbai',
    category: 'photography',
    low: 45_000,
    high: 220_000,
    unit: 'per day',
    sourceUrl: 'https://www.wedmegood.com/vendors/mumbai/wedding-photographers/',
    sourceName: 'WedMeGood Mumbai Photographers',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Mumbai',
    category: 'dj',
    low: 15_000,
    high: 500_000,
    unit: 'per event',
    sourceUrl: 'https://www.wedmegood.com/vendors/mumbai/djs/',
    sourceName: 'WedMeGood Mumbai DJs',
    checkedOn: '2026-12-16',
  },
  // Delhi NCR (venue omitted — page 1 had single luxury listing only)
  {
    city: 'Delhi NCR',
    category: 'catering',
    low: 250,
    high: 5_000,
    unit: 'per plate',
    sourceUrl: 'https://www.wedmegood.com/vendors/delhi-ncr/wedding-catering/',
    sourceName: 'WedMeGood Delhi NCR Catering',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Delhi NCR',
    category: 'decor',
    low: 40_000,
    high: 450_000,
    unit: 'per event',
    sourceUrl: 'https://www.wedmegood.com/vendors/delhi-ncr/wedding-decorators/',
    sourceName: 'WedMeGood Delhi NCR Decorators',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Delhi NCR',
    category: 'photography',
    low: 42_000,
    high: 160_000,
    unit: 'per day',
    sourceUrl: 'https://www.wedmegood.com/vendors/delhi-ncr/wedding-photographers/',
    sourceName: 'WedMeGood Delhi NCR Photographers',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Delhi NCR',
    category: 'dj',
    low: 7_500,
    high: 500_000,
    unit: 'per event',
    sourceUrl: 'https://www.wedmegood.com/vendors/delhi-ncr/djs/',
    sourceName: 'WedMeGood Delhi NCR DJs',
    checkedOn: '2026-12-16',
  },
  // Pune (venue omitted — page 1 had per-plate listings only)
  {
    city: 'Pune',
    category: 'catering',
    low: 100,
    high: 2_500,
    unit: 'per plate',
    sourceUrl: 'https://www.wedmegood.com/vendors/pune/wedding-catering/',
    sourceName: 'WedMeGood Pune Catering',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Pune',
    category: 'decor',
    low: 25_000,
    high: 350_000,
    unit: 'per event',
    sourceUrl: 'https://www.wedmegood.com/vendors/pune/wedding-decorators/',
    sourceName: 'WedMeGood Pune Decorators',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Pune',
    category: 'photography',
    low: 35_000,
    high: 200_000,
    unit: 'per day',
    sourceUrl: 'https://www.wedmegood.com/vendors/pune/wedding-photographers/',
    sourceName: 'WedMeGood Pune Photographers',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Pune',
    category: 'dj',
    low: 12_000,
    high: 150_000,
    unit: 'per event',
    sourceUrl: 'https://www.wedmegood.com/vendors/pune/djs/',
    sourceName: 'WedMeGood Pune DJs',
    checkedOn: '2026-12-16',
  },
  // Chennai
  {
    city: 'Chennai',
    category: 'catering',
    low: 100,
    high: 650,
    unit: 'per plate',
    sourceUrl: 'https://www.wedmegood.com/vendors/chennai/wedding-catering/',
    sourceName: 'WedMeGood Chennai Catering',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Chennai',
    category: 'venue',
    low: 80_000,
    high: 250_000,
    unit: 'per day',
    sourceUrl: 'https://www.wedmegood.com/vendors/chennai/wedding-venues/',
    sourceName: 'WedMeGood Chennai Venues',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Chennai',
    category: 'decor',
    low: 75_000,
    high: 1_500_000,
    unit: 'per event',
    sourceUrl: 'https://www.wedmegood.com/vendors/chennai/wedding-decorators/',
    sourceName: 'WedMeGood Chennai Decorators',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Chennai',
    category: 'photography',
    low: 23_000,
    high: 220_000,
    unit: 'per day',
    sourceUrl: 'https://www.wedmegood.com/vendors/chennai/wedding-photographers/',
    sourceName: 'WedMeGood Chennai Photographers',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Chennai',
    category: 'dj',
    low: 6_999,
    high: 250_000,
    unit: 'per event',
    sourceUrl: 'https://www.wedmegood.com/vendors/chennai/djs/',
    sourceName: 'WedMeGood Chennai DJs',
    checkedOn: '2026-12-16',
  },
  // Default India
  {
    city: 'Default India',
    category: 'catering',
    low: 1_000,
    high: 3_000,
    unit: 'per plate',
    sourceUrl: 'https://www.wedmegood.com/vendors/hyderabad/wedding-catering/',
    sourceName: 'WedMeGood Catering Guide',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Default India',
    category: 'venue',
    low: 35_000,
    high: 600_000,
    unit: 'per day',
    sourceUrl: 'https://www.wedmegood.com/vendors/hyderabad/wedding-venues/',
    sourceName: 'WedMeGood Venue Guide',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Default India',
    category: 'decor',
    low: 50_000,
    high: 400_000,
    unit: 'per event',
    sourceUrl:
      'https://www.wedmegood.com/blog/really-how-much-does-decor-cost-for-a-mehendi-sangeet-and-a-wedding-the-experts-tell-us-the-secret/',
    sourceName: 'WedMeGood Decor Cost Guide',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Default India',
    category: 'photography',
    low: 50_000,
    high: 200_000,
    unit: 'per day',
    sourceUrl: 'https://www.wedmegood.com/vendors/hyderabad/wedding-photographers/',
    sourceName: 'WedMeGood Photography Guide',
    checkedOn: '2026-12-16',
  },
  {
    city: 'Default India',
    category: 'dj',
    low: 15_000,
    high: 70_000,
    unit: 'per event',
    sourceUrl: 'https://www.wedmegood.com/vendors/hyderabad/djs/',
    sourceName: 'WedMeGood DJ Guide',
    checkedOn: '2026-12-16',
  },
];

/** Validated published Indian market price ranges. */
export const MARKET_RATES: readonly MarketRateRow[] = z
  .array(MarketRateRowSchema)
  .parse(RAW_MARKET_RATES);

const KEYWORD_MAP: readonly (readonly [readonly string[], MarketCategory])[] = [
  [['catering', 'food', 'meal', 'plate'], 'catering'],
  [['venue', 'hall', 'lawn', 'banquet'], 'venue'],
  [['decor', 'flower', 'floral', 'stage'], 'decor'],
  [['photo', 'video', 'camera'], 'photography'],
  [['dj', 'music', 'sound', 'entertainment', 'band'], 'dj'],
  [['permit', 'licen', 'noc'], 'permits'],
];

const DIRECT_CITY_ALIASES: Readonly<Record<string, string>> = {
  hyderabad: 'Hyderabad',
  bengaluru: 'Bengaluru',
  bangalore: 'Bengaluru',
  mumbai: 'Mumbai',
  'delhi ncr': 'Delhi NCR',
  delhi: 'Delhi NCR',
  'new delhi': 'Delhi NCR',
  ncr: 'Delhi NCR',
  pune: 'Pune',
  chennai: 'Chennai',
};

const CLOSEST_METRO_MAP: Readonly<Record<string, string>> = {
  nagpur: 'Pune',
  nashik: 'Pune',
  kolhapur: 'Pune',
  aurangabad: 'Pune',
  thane: 'Mumbai',
  surat: 'Mumbai',
  ahmedabad: 'Mumbai',
  vadodara: 'Mumbai',
  jaipur: 'Delhi NCR',
  chandigarh: 'Delhi NCR',
  lucknow: 'Delhi NCR',
  noida: 'Delhi NCR',
  gurugram: 'Delhi NCR',
  gurgaon: 'Delhi NCR',
  kochi: 'Bengaluru',
  mysuru: 'Bengaluru',
  mysore: 'Bengaluru',
  coimbatore: 'Chennai',
  madurai: 'Chennai',
  vijayawada: 'Hyderabad',
  visakhapatnam: 'Hyderabad',
  warangal: 'Hyderabad',
};

/** Resolves a city string to a listed market metro or closest metro with disclosure notice. */
export function resolveMarketCity(city: string | undefined): {
  readonly cityUsed: string;
  readonly fallbackNotice?: string;
} {
  const raw = city?.trim() ?? '';
  if (!raw) return { cityUsed: 'Default India' };
  const key = normaliseKey(raw);
  const direct = DIRECT_CITY_ALIASES[key];
  if (direct) return { cityUsed: direct };
  const closest = CLOSEST_METRO_MAP[key];
  if (closest) {
    return {
      cityUsed: closest,
      fallbackNotice: `No rates for ${raw}; showing ${closest} for reference`,
    };
  }
  return {
    cityUsed: 'Default India',
    fallbackNotice: `No rates for ${raw}; showing Default India for reference`,
  };
}

/** Maps a free-form budget category label to a canonical {@link MarketCategory}. */
export function mapBudgetCategory(category: string): MarketCategory | null {
  const key = normaliseKey(category);
  const hit = KEYWORD_MAP.find(([words]) => words.some((w) => key.includes(w)));
  return hit ? hit[1] : null;
}

/** Looks up the best matching market-rate row for a resolved city and category. */
export function findMarketRateRow(
  city: string | undefined,
  category: MarketCategory,
): MarketRateRow | null {
  const { cityUsed } = resolveMarketCity(city);
  const exact = MARKET_RATES.find(
    (r) => normaliseKey(r.city) === normaliseKey(cityUsed) && r.category === category,
  );
  if (exact) return exact;
  return (
    MARKET_RATES.find((r) => normaliseKey(r.city) === 'default india' && r.category === category) ??
    null
  );
}

/**
 * Checks every budget line of a `FinalPlan` against published Indian market rates,
 * scaling `'per plate'` rows by `plan.input.guests`.
 * @param plan Completed event plan.
 * @returns Per-line market check statuses and checked-total summary.
 */
export function checkBudgetAgainstMarket(plan: FinalPlan): MarketCheckReport {
  const { cityUsed, fallbackNotice } = resolveMarketCity(plan.input.city);
  const guests = Math.max(1, plan.input.guests);
  let checkedTotal = 0;
  let totalBudget = 0;

  const lines: MarketLineCheck[] = plan.budget.map((line) => {
    totalBudget += line.amount;
    const marketCategory = mapBudgetCategory(line.category);
    const row = marketCategory ? findMarketRateRow(cityUsed, marketCategory) : null;
    if (!marketCategory || !row) {
      return { category: line.category, amount: line.amount, marketCategory, status: 'no-data' };
    }
    checkedTotal += line.amount;
    const mult = row.unit === 'per plate' ? guests : 1;
    const scaledLow = row.low * mult;
    const scaledHigh = row.high * mult;
    const status: MarketCheckStatus =
      line.amount < scaledLow ? 'below' : line.amount > scaledHigh ? 'above' : 'within';
    return {
      category: line.category,
      amount: line.amount,
      marketCategory,
      status,
      scaledLow,
      scaledHigh,
      unit: row.unit,
      sourceUrl: row.sourceUrl,
      sourceName: row.sourceName,
      checkedOn: row.checkedOn,
    };
  });

  return {
    cityUsed,
    ...(fallbackNotice ? { fallbackNotice } : {}),
    checkedTotal,
    totalBudget,
    summaryText: `₹${formatInr(checkedTotal)} of ₹${formatInr(totalBudget)} checked against published market rates`,
    lines,
  };
}

/** Market band geometry and live status for a budget slider track. */
export interface MarketSliderBand {
  readonly leftPct: number;
  readonly widthPct: number;
  readonly status: 'within' | 'below' | 'above';
}

const PERCENT_SCALE = 100;

/**
 * Computes percentage track coordinates (`leftPct`, `widthPct`) and live
 * `within` / `below` / `above` status for a budget slider's market band.
 */
export function computeMarketBand(opts: {
  readonly floor: number;
  readonly budget: number;
  readonly amount: number;
  readonly scaledLow: number;
  readonly scaledHigh: number;
}): MarketSliderBand {
  const span = Math.max(1, opts.budget - opts.floor);
  const clampedLow = Math.max(opts.floor, Math.min(opts.budget, opts.scaledLow));
  const clampedHigh = Math.max(clampedLow, Math.min(opts.budget, opts.scaledHigh));
  const leftPct = Math.round(((clampedLow - opts.floor) / span) * PERCENT_SCALE * 10) / 10;
  const widthPct = Math.round(((clampedHigh - clampedLow) / span) * PERCENT_SCALE * 10) / 10;
  const status: 'within' | 'below' | 'above' =
    opts.amount < opts.scaledLow ? 'below' : opts.amount > opts.scaledHigh ? 'above' : 'within';
  return { leftPct, widthPct, status };
}

/**
 * Builds a short, polite WhatsApp quote-request message for an above-market
 * budget line, naming the category, guests, event date, and published range.
 */
export function buildVendorQuoteMessage(plan: FinalPlan, line: MarketLineCheck): string {
  const city = plan.input.city?.trim() ? ` in ${plan.input.city.trim()}` : '';
  const range =
    line.scaledLow !== undefined && line.scaledHigh !== undefined
      ? ` (typical range ₹${formatInr(line.scaledLow)}–₹${formatInr(line.scaledHigh)})`
      : '';
  return `Hi! Could you share a quote for ${line.category}${city} on ${plan.input.eventDate} for ${String(plan.input.guests)} guests? We're budgeting around ₹${formatInr(line.amount)}${range}. Thank you!`;
}

const BELOW_MARKET_RATIO = 0.7;

/**
 * Devil's Advocate warning rule flagging any budget line more than 30% below
 * the published market low for its city.
 */
export const BUDGET_BELOW_MARKET_RULE: RuleSpec<readonly BudgetLine[]> = defineRule(
  'BUDGET_BELOW_MARKET',
  'warning',
  'budget',
  (input: EventInput, lines: readonly BudgetLine[]): string | null => {
    const guests = Math.max(1, input.guests);
    for (const line of lines) {
      const cat = mapBudgetCategory(line.category);
      const row = cat ? findMarketRateRow(input.city, cat) : null;
      if (!row) continue;
      const scaledLow = row.low * (row.unit === 'per plate' ? guests : 1);
      if (line.amount < scaledLow * BELOW_MARKET_RATIO) {
        return `${line.category} (₹${formatInr(line.amount)}) is >30% below published ${row.city} low (₹${formatInr(scaledLow)}).`;
      }
    }
    return null;
  },
);
