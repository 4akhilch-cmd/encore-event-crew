import { describe, expect, it } from 'vitest';
import { recordLatestClimateSummary } from '../../src/core/ag3/climate';
import { buildPlanBDrills } from '../../src/core/ag3/drills';
import { buildDrillsPanel } from '../../src/ui/ag3/tab-drills';
import { type FakeElement, installFakeDom, makeFixturePlan } from './ag3-test-helpers';

describe('core/ag3/drills', () => {
  it('computes all 7 drills with exact per-plate math, contingency impact, and most-likely flag', () => {
    recordLatestClimateSummary(null);
    const plan = makeFixturePlan();
    const drills = buildPlanBDrills(plan);
    expect(drills).toHaveLength(7);

    const rain = drills.find((d) => d.id === 'heavy-rain');
    expect(rain?.mostLikely).toBe(true);
    expect(rain?.moneyToMove).toBe(37500);
    expect(rain?.contingencyBefore).toBe(50000);
    expect(rain?.contingencyAfter).toBe(12500);
    expect(rain?.affectedBudget).toContain('Venue & Tent');
    expect(rain?.steps).toHaveLength(3);

    const extra = drills.find((d) => d.id === 'extra-guests');
    // catering 180000 / 200 = 900 per plate; 20% of 200 = 40 -> 36000
    expect(extra?.moneyToMove).toBe(36000);
    expect(extra?.contingencyAfter).toBe(14000);

    const noShows = drills.find((d) => d.id === 'no-shows');
    expect(noShows?.moneyToMove).toBe(0);
    expect(noShows?.contingencyAfter).toBe(50000);
  });

  it('handles plans without explicit catering/contingency/venue lines', () => {
    const plan = {
      ...makeFixturePlan({ city: undefined, venue: undefined, eventDate: '2026-12-15' }),
      budget: [{ category: 'General', amount: 100000, note: 'All-inclusive' }],
    };
    const drills = buildPlanBDrills(plan);
    expect(drills.find((d) => d.id === 'extra-guests')?.mostLikely).toBe(true);
    expect(drills.find((d) => d.id === 'heavy-rain')?.message).toContain('your city');

    const emptyBudget = buildPlanBDrills({ ...plan, budget: [] });
    expect(emptyBudget.find((d) => d.id === 'vendor-cancels')?.moneyToMove).toBeGreaterThan(0);
  });
});

describe('ui/ag3/tab-drills', () => {
  it('renders index cards, highlights most likely drill, and toggles drill details', () => {
    const cleanup = installFakeDom();
    try {
      const panel = buildDrillsPanel(makeFixturePlan()) as unknown as FakeElement;
      expect(panel.textContent).toContain('Most likely for your date');
      expect(panel.textContent).toContain('Heavy rain hits the venue');
      expect(panel.textContent).toContain('BEFORE → AFTER');
      const buttons = panel.queryAll(
        (n) => n.tagName === 'BUTTON' && n.textContent === 'Run drill',
      );
      expect(buttons.length).toBe(7);
      buttons[0]?.click();
      expect(buttons[0]?.textContent).toBe('Hide drill');
      const waLinks = panel.queryAll(
        (n) =>
          n.tagName === 'A' && (n.getAttribute('href') ?? '').startsWith('https://wa.me/?text='),
      );
      expect(waLinks.length).toBe(7);
    } finally {
      cleanup();
    }
  });
});
