import { describe, expect, it } from 'vitest';
import {
  checkBudgetAgainstMarket,
  mapBudgetCategory,
  MARKET_RATES,
  MarketRateRowSchema,
} from '../../src/core/ag1/market-rates';
import type { FinalPlan } from '../../src/core/types';

const BASE_PLAN: FinalPlan = {
  input: {
    eventType: 'wedding',
    eventDate: '2027-02-22',
    budget: 800_000,
    guests: 100,
    city: 'Hyderabad',
    today: '2026-12-16',
  },
  mastermind: { summary: 'Wedding', tasks: [] },
  schedule: [],
  budget: [
    { category: 'Catering', amount: 80_000, note: '100 plates' },
    { category: 'Venue', amount: 150_000, note: 'Banquet' },
    { category: 'Decor', amount: 10_000, note: 'Basic' },
    { category: 'DJ & Sound', amount: 120_000, note: 'Club DJ' },
    { category: 'Contingency', amount: 440_000, note: 'Reserve' },
  ],
  checklist: [],
  rounds: { schedule: 0, budget: 0, checklist: 0 },
  repaired: [],
  events: [],
  source: 'fallback',
};

describe('core/ag1/market-rates', () => {
  it('validates all market rows and rejects rows without https sourceUrl', () => {
    expect(MARKET_RATES.length).toBeGreaterThanOrEqual(8);
    for (const row of MARKET_RATES) {
      expect(row.sourceUrl.startsWith('https://')).toBe(true);
    }
    const bad = MarketRateRowSchema.safeParse({
      city: 'Hyderabad',
      category: 'catering',
      low: 500,
      high: 1000,
      unit: 'per plate',
      sourceUrl: 'http://insecure.example.com/rates',
      sourceName: 'Insecure',
      checkedOn: '2026-12-16',
    });
    expect(bad.success).toBe(false);
  });

  it('maps budget category keywords to canonical market categories', () => {
    expect(mapBudgetCategory('Catering & Food')).toBe('catering');
    expect(mapBudgetCategory('Banquet Hall Venue')).toBe('venue');
    expect(mapBudgetCategory('Floral Decor')).toBe('decor');
    expect(mapBudgetCategory('Candid Photography')).toBe('photography');
    expect(mapBudgetCategory('Entertainment / DJ')).toBe('dj');
    expect(mapBudgetCategory('Police Permits')).toBe('permits');
    expect(mapBudgetCategory('Contingency')).toBeNull();
  });

  it('scales per-plate rows by guests and classifies within, below, above, and no-data', () => {
    const report = checkBudgetAgainstMarket(BASE_PLAN);
    expect(report.summaryText).toBe(
      '₹3,60,000 of ₹8,00,000 checked against published market rates',
    );
    expect(report.lines[0]?.status).toBe('within');
    expect(report.lines[0]?.scaledLow).toBe(30_000);
    expect(report.lines[0]?.scaledHigh).toBe(109_900);
    expect(report.lines[1]?.status).toBe('within');
    expect(report.lines[2]?.status).toBe('below');
    expect(report.lines[3]?.status).toBe('above');
    expect(report.lines[4]?.status).toBe('no-data');

    const fallbackCity = checkBudgetAgainstMarket({
      ...BASE_PLAN,
      input: { ...BASE_PLAN.input, city: undefined },
    });
    expect(fallbackCity.cityUsed).toBe('Default India');
    expect(fallbackCity.lines[0]?.status).toBe('below');
  });
});
