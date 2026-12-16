import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BUDGET_BELOW_MARKET_RULE,
  buildVendorQuoteMessage,
  checkBudgetAgainstMarket,
  mapBudgetCategory,
  MARKET_RATES,
  MarketRateRowSchema,
} from '../../src/core/ag1/market-rates';
import { evaluateRule } from '../../src/core/check-rule-engine';
import type { FinalPlan } from '../../src/core/types';
import { buildMarketCheckCard } from '../../src/ui/ag1/market-check';
import { installFakeDom } from './ag1-dom-helper';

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

    const nagpur = checkBudgetAgainstMarket({
      ...BASE_PLAN,
      input: { ...BASE_PLAN.input, city: 'Nagpur' },
    });
    expect(nagpur.cityUsed).toBe('Pune');
    expect(nagpur.fallbackNotice).toBe('No rates for Nagpur; showing Pune for reference');

    const bengaluru = checkBudgetAgainstMarket({
      ...BASE_PLAN,
      input: { ...BASE_PLAN.input, city: 'Bengaluru' },
    });
    expect(bengaluru.cityUsed).toBe('Bengaluru');
    expect(bengaluru.lines[0]?.sourceName).toBe('WedMeGood Bengaluru Catering');
  });

  it('triggers BUDGET_BELOW_MARKET warning only when >30% below city published low', () => {
    const warn = evaluateRule(BUDGET_BELOW_MARKET_RULE, BASE_PLAN.input, [
      { category: 'Decor', amount: 8_000, note: 'Too low' },
    ]);
    expect(warn?.code).toBe('BUDGET_BELOW_MARKET');
    expect(warn?.severity).toBe('warning');

    const ok = evaluateRule(BUDGET_BELOW_MARKET_RULE, BASE_PLAN.input, [
      { category: 'Decor', amount: 14_000, note: 'Within 30% of 15k' },
      { category: 'Contingency', amount: 50_000, note: 'Reserve' },
    ]);
    expect(ok).toBeNull();
  });
});

describe('ui/ag1/market-check', () => {
  let restoreDom: (() => void) | null = null;

  afterEach(() => {
    restoreDom?.();
    restoreDom = null;
  });

  it('renders all 4 status badges, below-market warning sentence, and https source links', () => {
    restoreDom = installFakeDom();
    const card = buildMarketCheckCard(BASE_PLAN);
    expect(card.textContent).toContain('Market check (Hyderabad)');
    expect(card.textContent).toContain('Within range');
    expect(card.textContent).toContain('Below market');
    expect(card.textContent).toContain('Above market');
    expect(card.textContent).toContain('No published rate');
    expect(card.textContent).toContain('Below the published range: confirm what is included.');

    const links = card.querySelectorAll('a');
    expect(links.length).toBeGreaterThanOrEqual(4);
    for (const link of links) {
      expect(link.getAttribute('href')?.startsWith('https://')).toBe(true);
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
      expect(link.getAttribute('target')).toBe('_blank');
    }

    const nagpurCard = buildMarketCheckCard({
      ...BASE_PLAN,
      input: { ...BASE_PLAN.input, city: 'Nagpur' },
    });
    expect(nagpurCard.textContent).toContain('No rates for Nagpur; showing Pune for reference');

    const report = checkBudgetAgainstMarket(BASE_PLAN);
    const aboveLine = report.lines.find((l) => l.status === 'above');
    if (!aboveLine) throw new Error('Expected above-market line');
    const quoteMsg = buildVendorQuoteMessage(BASE_PLAN, aboveLine);
    expect(quoteMsg).toContain('DJ & Sound');
    expect(quoteMsg).toContain('100 guests');
    expect(quoteMsg).toContain('2027-02-22');
    expect(quoteMsg).toContain('₹15,000–₹70,000');

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { writeText } },
      configurable: true,
    });
    const quoteBtn = card.querySelector<HTMLButtonElement>('.ag1-quote-btn');
    if (!quoteBtn) throw new Error('Expected Ask for a quote button');
    quoteBtn.click();
    expect(writeText).toHaveBeenCalledWith(quoteMsg);
    expect(quoteBtn.textContent).toBe('Copied!');
  });
});
