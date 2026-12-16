import { afterEach, describe, expect, it } from 'vitest';
import { computeMarketBand } from '../../src/core/ag1/market-rates';
import {
  createBudgetHistory,
  getCategoryFloor,
  largestRemainderSplit,
  MAX_HISTORY_STATES,
  pushBudgetState,
  rebalanceBudget,
  redoBudgetState,
  undoBudgetState,
} from '../../src/core/ag1/rebalance';
import type { BudgetLine, EventInput, FinalPlan } from '../../src/core/types';
import { buildEditBudgetPanel } from '../../src/ui/ag1/tab-edit-budget';
import { installFakeDom } from './ag1-dom-helper';

const INPUT: EventInput = {
  eventType: 'wedding',
  eventDate: '2027-02-22',
  budget: 600_000,
  guests: 150,
  today: '2026-12-16',
};

const LINES: readonly BudgetLine[] = [
  { category: 'Venue', amount: 150_000, note: 'Hall' },
  { category: 'Catering', amount: 240_000, note: '150 guests' },
  { category: 'Decor', amount: 150_000, note: 'Stage' },
  { category: 'Contingency', amount: 60_000, note: '10% reserve' },
];

const PLAN: FinalPlan = {
  input: { ...INPUT, city: 'Hyderabad' },
  mastermind: { summary: 'Wedding', tasks: [] },
  schedule: [],
  budget: LINES,
  checklist: [],
  rounds: { schedule: 0, budget: 0, checklist: 0 },
  repaired: [],
  events: [],
  source: 'fallback',
};

describe('core/ag1/rebalance', () => {
  it('distributes odd totals exactly via largest-remainder rounding', () => {
    const split = largestRemainderSplit(100, [1, 1, 1]);
    expect(split).toEqual([34, 33, 33]);
    expect(split.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('rebalances other unlocked lines proportionally while keeping exact total and locked lines intact', () => {
    const res = rebalanceBudget({
      input: INPUT,
      lines: LINES,
      locked: new Set([3]),
      index: 0,
      nextAmount: 200_000,
    });
    expect(res.ok).toBe(true);
    expect(res.lines[0]?.amount).toBe(200_000);
    expect(res.lines[3]?.amount).toBe(60_000);
    expect(res.lines.reduce((a, l) => a + l.amount, 0)).toBe(600_000);
    expect(res.issues.filter((i) => i.severity === 'error')).toHaveLength(0);
  });

  it('refuses changes that violate catering/contingency floors or when all other lines are locked', () => {
    const belowCatering = rebalanceBudget({
      input: INPUT,
      lines: LINES,
      locked: new Set(),
      index: 1,
      nextAmount: getCategoryFloor(INPUT, 'Catering') - 1_000,
    });
    expect(belowCatering.ok).toBe(false);
    expect(belowCatering.error).toContain('minimum floor');

    const allOthersLocked = rebalanceBudget({
      input: INPUT,
      lines: LINES,
      locked: new Set([1, 2, 3]),
      index: 0,
      nextAmount: 180_000,
    });
    expect(allOthersLocked.ok).toBe(false);
    expect(allOthersLocked.error).toContain('Unlock at least one other category');

    const impossibleMax = rebalanceBudget({
      input: INPUT,
      lines: LINES,
      locked: new Set([2, 3]),
      index: 0,
      nextAmount: 550_000,
    });
    expect(impossibleMax.ok).toBe(false);
    expect(impossibleMax.error).toContain('Max for Venue');

    expect(
      rebalanceBudget({ input: INPUT, lines: LINES, locked: new Set(), index: 99, nextAmount: 100 })
        .ok,
    ).toBe(false);
    expect(
      rebalanceBudget({
        input: INPUT,
        lines: LINES,
        locked: new Set([0]),
        index: 0,
        nextAmount: 160_000,
      }).ok,
    ).toBe(false);
    expect(
      rebalanceBudget({
        input: INPUT,
        lines: LINES,
        locked: new Set([1, 2, 3]),
        index: 0,
        nextAmount: 150_000,
      }).ok,
    ).toBe(true);
    expect(largestRemainderSplit(100, [])).toEqual([]);
    expect(largestRemainderSplit(100, [0, 0])).toEqual([50, 50]);
    expect(largestRemainderSplit(100, [1, 2, 4])).toEqual([14, 29, 57]);
    expect(
      rebalanceBudget({
        input: INPUT,
        lines: LINES,
        locked: new Set(),
        index: 0,
        nextAmount: Number.NaN,
      }).ok,
    ).toBe(false);
    expect(getCategoryFloor({ ...INPUT, budget: 10_000, guests: 500 }, 'Catering')).toBe(0);
  });

  it('supports bounded 20-state Undo and Redo history', () => {
    let hist = createBudgetHistory(LINES);
    expect(undoBudgetState(hist)).toBe(hist);
    expect(redoBudgetState(hist)).toBe(hist);
    const first = LINES[0];
    if (!first) throw new Error('Missing first line');
    for (let i = 1; i <= MAX_HISTORY_STATES + 5; i += 1) {
      hist = pushBudgetState(hist, [{ ...first, amount: 150_000 + i }, ...LINES.slice(1)]);
    }
    expect(hist.past).toHaveLength(MAX_HISTORY_STATES);
    const prevAmount = hist.present[0]?.amount;
    hist = undoBudgetState(hist);
    expect(hist.present[0]?.amount).toBe((prevAmount ?? 0) - 1);
    hist = redoBudgetState(hist);
    expect(hist.present[0]?.amount).toBe(prevAmount);
  });
});

describe('ui/ag1/tab-edit-budget', () => {
  let restoreDom: (() => void) | null = null;

  afterEach(() => {
    restoreDom?.();
    restoreDom = null;
  });

  it('renders rows with lock toggles, sliders, rule-pass chip, and undo/reset controls', () => {
    restoreDom = installFakeDom();
    const panel = buildEditBudgetPanel(PLAN);
    expect(panel.textContent).toContain('Total: ₹6,00,000');
    expect(panel.textContent).toContain('All budget rules pass');
    const lockBtns = panel.querySelectorAll('.ag1-lock-btn');
    expect(lockBtns).toHaveLength(4);
    (lockBtns[0] as HTMLButtonElement).click();
    expect(panel.textContent).toContain('🔒 Locked');
    expect(panel.textContent).toContain('Market ');
    expect(panel.textContent).toContain('(WedMeGood)');
    expect(panel.querySelectorAll('.ag1-market-band').length).toBeGreaterThanOrEqual(2);
  });

  it('computes slider market band percentages and live Within/Below/Above status', () => {
    const within = computeMarketBand({
      floor: 0,
      budget: 600_000,
      amount: 150_000,
      scaledLow: 120_000,
      scaledHigh: 240_000,
    });
    expect(within.leftPct).toBe(20);
    expect(within.widthPct).toBe(20);
    expect(within.status).toBe('within');

    const below = computeMarketBand({
      floor: 0,
      budget: 600_000,
      amount: 60_000,
      scaledLow: 120_000,
      scaledHigh: 240_000,
    });
    expect(below.status).toBe('below');

    const above = computeMarketBand({
      floor: 0,
      budget: 600_000,
      amount: 300_000,
      scaledLow: 120_000,
      scaledHigh: 240_000,
    });
    expect(above.status).toBe('above');
  });
});
