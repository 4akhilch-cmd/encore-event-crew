import { afterEach, describe, expect, it } from 'vitest';
import { mulberry32, runBudgetMonteCarlo } from '../../src/core/ag1/monte-carlo';
import type { BudgetLine, FinalPlan } from '../../src/core/types';
import { buildBudgetRiskPanel } from '../../src/ui/ag1/tab-budget-risk';
import { installFakeDom } from './ag1-dom-helper';

const LINES: readonly BudgetLine[] = [
  { category: 'Venue', amount: 200_000, note: 'Hall' },
  { category: 'Catering', amount: 300_000, note: '200 guests' },
  { category: 'Decor', amount: 120_000, note: 'Stage' },
  { category: 'Entertainment', amount: 80_000, note: 'DJ' },
  { category: 'Logistics', amount: 50_000, note: 'Transport' },
  { category: 'Contingency', amount: 50_000, note: 'Reserve' },
];

const PLAN: FinalPlan = {
  input: {
    eventType: 'wedding',
    eventDate: '2027-02-22',
    budget: 800_000,
    guests: 200,
    today: '2026-12-16',
  },
  mastermind: { summary: 'Wedding', tasks: [] },
  schedule: [],
  budget: LINES,
  checklist: [],
  rounds: { schedule: 0, budget: 0, checklist: 0 },
  repaired: [],
  events: [],
  source: 'fallback',
};

describe('core/ag1/monte-carlo', () => {
  it('is strictly deterministic for the same seed and changes with a different seed', () => {
    const r1 = runBudgetMonteCarlo(LINES, 800_000, 42);
    const r2 = runBudgetMonteCarlo(LINES, 800_000, 42);
    const r3 = runBudgetMonteCarlo(LINES, 800_000, 999);
    expect(r1).toEqual(r2);
    expect(r1.p90).not.toBe(r3.p90);
  });

  it('satisfies statistical invariants across multiple seeds', () => {
    for (const seed of [1, 77, 12_345, 999_999]) {
      const res = runBudgetMonteCarlo(LINES, 800_000, seed);
      expect(res.p50).toBeLessThanOrEqual(res.p90);
      expect(res.minTotal).toBeLessThanOrEqual(res.p50);
      expect(res.p90).toBeLessThanOrEqual(res.maxTotal);
      expect(res.probWithinBudget).toBeGreaterThanOrEqual(0);
      expect(res.probWithinBudget).toBeLessThanOrEqual(1);
      expect(res.expectedOverrun).toBeGreaterThanOrEqual(0);
      expect(res.histogram).toHaveLength(20);
      expect(res.histogram.reduce((a, b) => a + b.count, 0)).toBe(1_000);
      expect(res.topRiskLines).toHaveLength(3);
      expect(res.topRiskLines.some((l) => l.category === 'Contingency')).toBe(false);
    }
  });

  it('produces uniform values in [0, 1) from mulberry32', () => {
    const rng = mulberry32(12345);
    for (let i = 0; i < 50; i += 1) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('handles empty lines, zero runs, and fixed-only categories cleanly', () => {
    const empty = runBudgetMonteCarlo([], 100_000, 1, 0);
    expect(empty.p50).toBe(100_000);
    expect(empty.topRiskLines).toEqual([]);

    const fixedOnly = runBudgetMonteCarlo(
      [{ category: 'Contingency', amount: 50_000, note: 'Fixed' }],
      50_000,
      7,
      20,
    );
    expect(fixedOnly.probWithinBudget).toBe(1);
    expect(fixedOnly.topRiskLines).toEqual([]);
  });
});

describe('ui/ag1/tab-budget-risk', () => {
  let restoreDom: (() => void) | null = null;

  afterEach(() => {
    restoreDom?.();
    restoreDom = null;
  });

  it('renders headline, 20 histogram bars, top 3 risk lines, and re-rolls on click', () => {
    restoreDom = installFakeDom();
    const panel = buildBudgetRiskPanel(PLAN);
    expect(panel.textContent).toContain('chance you stay within ₹8,00,000');
    expect(panel.textContent).toContain('Bad-day total (P90)');
    expect(panel.querySelectorAll('.ag1-hist-bar')).toHaveLength(20);
    const before = panel.textContent;
    const btn = panel.querySelector<HTMLButtonElement>('.ag1-reroll-btn');
    if (!btn) throw new Error('Missing reroll button');
    btn.click();
    expect(panel.textContent).not.toBe(before);
  });
  it('treats contingency as a reserve that absorbs overruns instead of spending it', () => {
    const withReserve: readonly BudgetLine[] = [
      { category: 'Venue', amount: 150_000, note: 'Hall' },
      { category: 'Catering', amount: 225_000, note: '150 guests' },
      { category: 'Decor', amount: 105_000, note: 'Stage' },
      { category: 'Entertainment', amount: 72_000, note: 'DJ' },
      { category: 'Contingency', amount: 48_000, note: 'Reserve' },
    ];
    const result = runBudgetMonteCarlo(withReserve, 600_000, 7);
    expect(result.probWithinBudget).toBeGreaterThan(0.3);
    expect(result.probWithinBudget).toBeLessThan(1);
  });
});
