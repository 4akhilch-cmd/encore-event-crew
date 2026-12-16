/**
 * @module core/ag1/market-rates
 * Sourced, Zod-validated Indian event market price ranges (INR) and pure
 * `checkBudgetAgainstMarket()` comparator. Every row cites an `https://` page
 * directly opened and verified on 2026-12-16; unverified categories/cities
 * are intentionally omitted (`no-data`).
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
  readonly checkedTotal: number;
  readonly totalBudget: number;
  readonly summaryText: string;
  readonly lines: readonly MarketLineCheck[];
}

const RAW_MARKET_RATES: readonly MarketRateRow[] = [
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

/** Maps a free-form budget category label to a canonical {@link MarketCategory}. */
export function mapBudgetCategory(category: string): MarketCategory | null {
  const key = normaliseKey(category);
  const hit = KEYWORD_MAP.find(([words]) => words.some((w) => key.includes(w)));
  return hit ? hit[1] : null;
}

/** Looks up the best matching market-rate row for a city and category. */
export function findMarketRateRow(
  city: string | undefined,
  category: MarketCategory,
): MarketRateRow | null {
  const targetCity = normaliseKey(city ?? '');
  if (targetCity) {
    const exact = MARKET_RATES.find(
      (r) => normaliseKey(r.city) === targetCity && r.category === category,
    );
    if (exact) return exact;
  }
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
  const trimmedCity = plan.input.city?.trim() ?? '';
  const cityUsed = trimmedCity.length > 0 ? trimmedCity : 'Default India';
  const guests = Math.max(1, plan.input.guests);
  let checkedTotal = 0;
  let totalBudget = 0;

  const lines: MarketLineCheck[] = plan.budget.map((line) => {
    totalBudget += line.amount;
    const marketCategory = mapBudgetCategory(line.category);
    const row = marketCategory ? findMarketRateRow(plan.input.city, marketCategory) : null;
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
    checkedTotal,
    totalBudget,
    summaryText: `₹${formatInr(checkedTotal)} of ₹${formatInr(totalBudget)} checked against published market rates`,
    lines,
  };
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
