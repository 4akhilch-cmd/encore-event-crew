import { afterEach, describe, expect, it } from 'vitest';
import { comparePlans, generatePlanId } from '../../src/core/ag1/compare';
import type { EventInput, FinalPlan } from '../../src/core/types';
import {
  deleteSavedPlan,
  duplicateSavedPlan,
  loadSavedPlans,
  renameSavedPlan,
  restoreSavedPlan,
  saveFinishedPlan,
} from '../../src/ui/ag1/saved-plans';
import { buildMyPlansPanel } from '../../src/ui/ag1/tab-my-plans';
import { installFakeDom } from './ag1-dom-helper';

const INPUT_A: EventInput = {
  eventType: 'wedding',
  eventDate: '2027-02-22',
  budget: 600_000,
  guests: 150,
  city: 'Hyderabad',
  today: '2026-12-16',
};

const PLAN_A: FinalPlan = {
  input: INPUT_A,
  mastermind: { summary: 'Wedding', tasks: [] },
  schedule: [{ id: 's1', date: '2027-02-22', title: 'Wedding', phase: 'event-day' }],
  budget: [
    { category: 'Venue', amount: 150_000, note: 'Hall' },
    { category: 'Catering', amount: 390_000, note: 'Food' },
    { category: 'Contingency', amount: 60_000, note: 'Reserve' },
  ],
  checklist: [{ id: 'c1', text: 'Book', dueDate: '2027-01-10' }],
  rounds: { schedule: 0, budget: 0, checklist: 0 },
  repaired: [],
  events: [],
  source: 'fallback',
};

const PLAN_B: FinalPlan = {
  ...PLAN_A,
  input: { ...INPUT_A, budget: 800_000, guests: 200 },
  budget: [
    { category: 'Venue', amount: 200_000, note: 'Hall' },
    { category: 'Catering', amount: 520_000, note: 'Food' },
    { category: 'Contingency', amount: 80_000, note: 'Reserve' },
  ],
};

describe('core/ag1/compare & ui/ag1/saved-plans', () => {
  let restoreDom: (() => void) | null = null;

  afterEach(() => {
    restoreDom?.();
    restoreDom = null;
  });

  it('generates deterministic EN-XXXX-XXXX IDs without 0/O/1/I', () => {
    const id1 = generatePlanId(INPUT_A, 1_700_000_000_000);
    const id2 = generatePlanId(INPUT_A, 1_700_000_000_000);
    expect(id1).toBe(id2);
    expect(id1).toMatch(/^EN-[23456789A-HJ-NP-Z]{4}-[23456789A-HJ-NP-Z]{4}$/);
  });

  it('computes pure side-by-side plan comparison diffs', () => {
    const diff = comparePlans(PLAN_A, PLAN_B);
    expect(diff.totalBudgetA).toBe(600_000);
    expect(diff.totalBudgetB).toBe(800_000);
    expect(diff.budgetRows.find((r) => r.category === 'Venue')?.delta).toBe(50_000);
  });

  it('handles inputs without city or venue and categories present in only one plan', () => {
    const bare: EventInput = { ...INPUT_A, city: undefined };
    expect(generatePlanId(bare, 0)).toMatch(/^EN-/);
    expect(generatePlanId({ ...INPUT_A, venue: 'outdoor' }, 0)).not.toBe(
      generatePlanId(INPUT_A, 0),
    );
    const onlyB: FinalPlan = {
      ...PLAN_B,
      budget: [...PLAN_B.budget, { category: 'Decor', amount: 40_000, note: 'Flowers' }],
    };
    const onlyA: FinalPlan = {
      ...PLAN_A,
      budget: [...PLAN_A.budget, { category: 'Music', amount: 25_000, note: 'DJ' }],
    };
    const diff = comparePlans(onlyA, onlyB);
    expect(diff.budgetRows.find((r) => r.category === 'Decor')).toEqual({
      category: 'Decor',
      amountA: 0,
      amountB: 40_000,
      delta: 40_000,
    });
    expect(diff.budgetRows.find((r) => r.category === 'Music')?.delta).toBe(-25_000);
  });

  it('saves up to 20 plans with LRU eviction, rename, duplicate, delete + undo, and My plans tab', () => {
    restoreDom = installFakeDom();
    for (let i = 0; i < 22; i += 1) {
      saveFinishedPlan(PLAN_A, 1_000 + i);
    }
    const list = loadSavedPlans();
    expect(list).toHaveLength(20);
    const first = list[0];
    if (!first) throw new Error('Missing saved plan');
    renameSavedPlan(first.id, 'Renamed Wedding');
    expect(loadSavedPlans().find((p) => p.id === first.id)?.name).toBe('Renamed Wedding');
    const copy = duplicateSavedPlan(first.id, 9_999);
    expect(copy?.name).toContain('(copy)');
    const removed = deleteSavedPlan(first.id);
    expect(removed?.id).toBe(first.id);
    if (removed) restoreSavedPlan(removed);
    expect(loadSavedPlans().some((p) => p.id === first.id)).toBe(true);

    const panel = buildMyPlansPanel(PLAN_B);
    expect(panel.textContent).toContain('Saved Plans (20 / 20)');
  });
});
