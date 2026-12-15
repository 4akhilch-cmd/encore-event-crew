import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FinalPlan } from '../../src/core/types';
import { buildCockpitSection } from '../../src/ui/ag2/cockpit';
import { buildBudgetDonut, computeCockpitData } from '../../src/ui/ag2/cockpit-data';
import { hashEventInput } from '../../src/ui/format';
import { type FakeElement, installDomMock } from './ag2-dom-mock';

const SAMPLE_PLAN: FinalPlan = {
  input: {
    eventType: 'wedding',
    eventDate: '2027-02-22',
    budget: 600_000,
    guests: 150,
    today: '2026-12-09',
    city: 'Hyderabad',
    venue: 'outdoor',
    startTime: '18:00',
    notes: 'Evening outdoor reception',
  },
  mastermind: { summary: 'Three workstreams.', tasks: [] },
  schedule: [
    { id: 's1', date: '2026-12-15', title: 'Book venue', phase: 'planning' },
    { id: 's2', date: '2027-02-22', title: 'Wedding evening', phase: 'event-day' },
  ],
  budget: [
    { category: 'Venue', amount: 180_000, note: 'Lawn' },
    { category: 'Catering', amount: 210_000, note: '150 guests' },
    { category: 'Decor', amount: 174_000, note: 'Stage & lights' },
    { category: 'Contingency', amount: 36_000, note: '6% reserve' },
  ],
  checklist: [
    { id: 'c1', text: 'Confirm guest list', dueDate: '2026-12-20' },
    { id: 'c2', text: 'Lock caterer', dueDate: '2027-01-10' },
    { id: 'c3', text: 'Order rain canopy', dueDate: '2027-02-01' },
  ],
  rounds: { schedule: 0, budget: 1, checklist: 0 },
  repaired: [],
  events: [],
  source: 'ai',
};

describe('ui/ag2/cockpit', () => {
  let restoreDom: () => void;

  beforeEach(() => {
    restoreDom = installDomMock();
  });

  afterEach(() => {
    restoreDom();
  });

  it('computes all 8 KPI tiles and budget donut slices deterministically', () => {
    const hash = hashEventInput(SAMPLE_PLAN.input);
    const store = new Map<string, string>([
      [
        `encore:ag3:guests:${hash}`,
        JSON.stringify([
          {
            id: 'g1',
            name: 'Asha',
            phone: '',
            side: 'bride',
            rsvp: 'yes',
            diet: 'veg',
            plusOnes: 1,
          },
        ]),
      ],
      [`encore:ag3:quotes:${hash}`, JSON.stringify({ Venue: 175_000 })],
    ]);
    const storage = { getItem: (k: string) => store.get(k) ?? null };
    const data = computeCockpitData(SAMPLE_PLAN, { storage });
    expect(data.tiles).toHaveLength(8);
    expect(data.tiles.map((t) => t.id)).toEqual([
      'health',
      'budget-odds',
      'rain-odds',
      'date-clashes',
      'permissions',
      'countdown',
      'guests',
      'vendors',
    ]);
    expect(data.tiles.find((t) => t.id === 'vendors')?.valueText).toBe('1 / 4');
    const odds = data.tiles.find((t) => t.id === 'budget-odds')?.numericTarget ?? -1;
    expect(odds).toBeGreaterThan(1); // a percentage (0-100), not a 0-1 fraction
    expect(odds).toBeLessThanOrEqual(100);
    expect(data.tiles.find((t) => t.id === 'countdown')?.extraItems).toHaveLength(3);
    expect(data.donutSlices).toHaveLength(4);
    expect(data.donutGradient).toContain('conic-gradient(');
    expect(data.totalBudget).toBe(600_000);
  });

  it('handles empty budget in buildBudgetDonut and renders cockpit DOM section', () => {
    expect(buildBudgetDonut([]).total).toBe(0);
    const section = buildCockpitSection(SAMPLE_PLAN, { storage: null }) as unknown as FakeElement;
    expect(section.id).toBe('results-cockpit');
    expect(section.findAll((el) => el.classList.contains('cockpit-tile'))).toHaveLength(8);
    expect(section.findAll((el) => el.classList.contains('cockpit-donut-ring'))).toHaveLength(1);
  });
});
