import { describe, expect, it } from 'vitest';
import {
  buildOuterArcPath,
  buildPetalPath,
  buildRangoliSegments,
  formatCompactInr,
  formatCompactRange,
  polarPoint,
  RANGOLI_TOKENS,
} from '../../src/core/ag1/rangoli-math';
import type { FinalPlan } from '../../src/core/types';

function makePlan(city: string | undefined, guests: number): FinalPlan {
  return {
    input: {
      eventType: 'wedding',
      eventDate: '2027-02-14',
      today: '2026-12-16',
      guests,
      budget: 450_000,
      city,
    },
    mastermind: { summary: 'Test', tasks: [] },
    schedule: [],
    budget: [],
    checklist: [],
    events: [],
    repaired: [],
    rounds: { schedule: 1, budget: 1, checklist: 1 },
    source: 'fallback',
  };
}

describe('core/ag1/rangoli-math', () => {
  it('formats compact rupees and ranges cleanly across lakhs, thousands, and rupees', () => {
    expect(formatCompactInr(240_000)).toBe('₹2.4L');
    expect(formatCompactInr(200_000)).toBe('₹2L');
    expect(formatCompactInr(45_000)).toBe('₹45k');
    expect(formatCompactInr(850)).toBe('₹850');
    expect(formatCompactRange(180_000, 260_000)).toBe('₹1.8-2.6L');
    expect(formatCompactRange(20_000, 50_000)).toBe('₹20k-50k');
  });

  it('computes polar coordinates, petal paths, and outer arc paths', () => {
    const [x, y] = polarPoint(100, 100, 50, 0);
    expect(x).toBe(150);
    expect(y).toBe(100);

    const smallPetal = buildPetalPath({
      cx: 100,
      cy: 100,
      innerR: 40,
      outerR: 90,
      startAngle: 0,
      endAngle: 0.05,
    });
    expect(smallPetal).toContain('M ');

    const widePetal = buildPetalPath({
      cx: 100,
      cy: 100,
      innerR: 40,
      outerR: 90,
      startAngle: 0,
      endAngle: Math.PI * 1.2,
    });
    expect(widePetal).toContain(' 1 0 ');

    const smallArc = buildOuterArcPath({
      cx: 100,
      cy: 100,
      radius: 95,
      startAngle: 0,
      endAngle: 0.05,
    });
    expect(smallArc).toContain(' A 95 95 0 0 1 ');

    const wideArc = buildOuterArcPath({
      cx: 100,
      cy: 100,
      radius: 95,
      startAngle: 0,
      endAngle: Math.PI * 1.3,
    });
    expect(wideArc).toContain(' A 95 95 0 1 1 ');
  });

  it('computes segment angles, token colours, market statuses, and zero-budget fallback', () => {
    const segments = buildRangoliSegments(
      makePlan('Hyderabad', 150),
      [
        { category: 'Catering & Food', amount: 240_000, note: 'Veg' },
        { category: 'Decor', amount: 150_000, note: 'Stage' },
        { category: 'Contingency', amount: 60_000, note: 'Reserve' },
      ],
      (n) => `₹${String(n)}`,
    );
    expect(segments.length).toBe(3);
    expect(segments[0]?.color).toBe(RANGOLI_TOKENS[0]);
    expect(segments[0]?.detailText).toContain('Catering & Food ₹240000');
    expect(segments[0]?.marketRangeShort).not.toBeNull();
    expect(segments[2]?.marketStatus).toBe('no-data');
    expect(segments[2]?.marketRangeShort).toBeNull();

    const zeroSegments = buildRangoliSegments(
      makePlan(undefined, 50),
      [{ category: 'Misc', amount: 0, note: 'Zero' }],
      (n) => `₹${String(n)}`,
    );
    expect(zeroSegments[0]?.pct).toBe(0);
  });
});
