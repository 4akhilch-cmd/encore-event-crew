import { describe, expect, it } from 'vitest';
import { buildNaiveSoloPlan } from '../../src/core/ag1/naive-plan';
import { baselineBudget, baselineChecklist, baselineSchedule } from '../../src/core/baseline';
import type { EventInput, FinalPlan } from '../../src/core/types';
import { buildRangoliDonut } from '../../src/ui/ag1/rangoli-donut';
import { JUDGE_TAB } from '../../src/ui/ag1/tab-judge';
import { SOLO_TAB } from '../../src/ui/ag1/tab-solo';
import { computeCockpitData } from '../../src/ui/ag2/cockpit-data';
import { buildWeatherPanel } from '../../src/ui/ag3/tab-weather';
import { hashEventInput } from '../../src/ui/format';
import { buildChecklistPanel } from '../../src/ui/tab-checklist-trail';
import { buildBudgetPanel, buildSchedulePanel } from '../../src/ui/tab-schedule-budget';
import { installFakeDom } from './ag1-dom-helper';

function makeFixturePlan(): FinalPlan {
  const input: EventInput = {
    eventType: 'wedding',
    eventDate: '2027-02-14',
    today: '2026-12-16',
    guests: 150,
    budget: 600_000,
    city: 'Hyderabad',
    venue: 'outdoor',
    startTime: '18:00',
  };
  return {
    input,
    mastermind: { summary: 'Fixture plan', tasks: [] },
    schedule: [
      { id: 's1', date: '2026-12-20', title: 'Shortlist venues', phase: 'planning' },
      { id: 's2', date: '2027-01-02', title: 'Lock venue', phase: 'booking' },
      { id: 's3', date: '2027-01-10', title: 'Book caterer', phase: 'booking' },
      { id: 's4', date: '2027-01-25', title: 'Send invitations', phase: 'booking' },
      { id: 's5', date: '2027-02-10', title: 'Confirm sound', phase: 'final-week' },
      { id: 's6', date: '2027-02-14', title: 'Ceremony & reception', phase: 'event-day' },
    ],
    budget: [
      { category: 'Catering & Food', amount: 240_000, note: 'Veg + non-veg' },
      { category: 'Venue Rental', amount: 150_000, note: 'Lawn' },
      { category: 'Decor & Lighting', amount: 150_000, note: 'Marigold' },
      { category: 'Contingency', amount: 60_000, note: '10%' },
    ],
    checklist: Array.from({ length: 10 }, (_, idx) => ({
      id: `c${String(idx + 1)}`,
      text: `Checklist task ${String(idx + 1)}`,
      dueDate: '2027-01-15',
    })),
    events: [
      {
        round: 1,
        workstream: 'budget',
        agent: 'devils-advocate',
        kind: 'reject',
        message: 'Over budget',
        issues: [
          {
            code: 'BUDGET_OVER_CAP',
            severity: 'error',
            workstream: 'budget',
            message: 'Total exceeded cap',
          },
        ],
      },
      {
        round: 2,
        workstream: 'budget',
        agent: 'workhorse',
        kind: 'revise',
        message: 'Trimmed decor',
        issues: [],
      },
    ],
    repaired: [],
    rounds: { schedule: 1, budget: 2, checklist: 1 },
    source: 'fallback',
  };
}

describe('Utsav + Mela R7 B1-B5 result tabs', () => {
  it('renders B4 invitation schedule timeline with marigold thread, phase pills, and event-day arch', () => {
    const cleanup = installFakeDom();
    try {
      const panel = buildSchedulePanel(makeFixturePlan().schedule, '19:30');
      expect(panel.className).toContain('ag1-invitation-schedule');
      expect(panel.querySelector('.ag1-marigold-timeline')).not.toBeNull();
      expect(panel.querySelector('.ag1-tl-item')).not.toBeNull();
      expect(panel.querySelector('.ag1-phase-planning')).not.toBeNull();
      expect(panel.querySelector('.ag1-date-chip')).not.toBeNull();
      expect(panel.querySelector('.ag1-arch-card')).not.toBeNull();
      expect(panel.querySelector('.ag1-event-time')?.textContent).toBe('19:30');
    } finally {
      cleanup();
    }
  });

  it('renders B3 Rangoli stage first in Budget tab, with petals, market arcs, and arch stat cards', () => {
    const cleanup = installFakeDom();
    try {
      const plan = makeFixturePlan();
      const rangoli = buildRangoliDonut(plan);
      expect(rangoli.className).toContain('ag1-rangoli-stage');
      expect(rangoli.querySelector('.ag1-rangoli-mandala')).not.toBeNull();
      expect(rangoli.querySelector('.ag1-rangoli-market-gold')).not.toBeNull();
      expect(rangoli.querySelectorAll('.ag1-rangoli-petal').length).toBe(4);
      expect(rangoli.querySelector('.ag1-rangoli-total')?.textContent).toContain('₹6,00,000');
      expect(rangoli.querySelectorAll('.ag1-rangoli-legend-btn').length).toBe(4);
      expect(rangoli.querySelector('.ag1-rangoli-market-arc')).not.toBeNull();

      const panel = buildBudgetPanel(plan);
      expect(panel.children[0]?.className).toContain('ag1-rangoli-stage');
      expect(panel.querySelectorAll('.ag1-arch-stat').length).toBe(3);
      expect(panel.querySelector('.ag1-utsav-bar-0')).not.toBeNull();
      expect(panel.querySelector('.ag1-market-card')).not.toBeNull();
      expect(panel.querySelector('.ag1-source-link')).not.toBeNull();
    } finally {
      cleanup();
    }
  });

  it('shows seasonal weather estimate immediately in Weather tab and Cockpit rain tile', async () => {
    const cleanup = installFakeDom();
    const prevFetch = (globalThis as Record<string, unknown>)['fetch'];
    (globalThis as Record<string, unknown>)['fetch'] = () => Promise.reject(new Error('offline'));
    try {
      const plan = makeFixturePlan();
      const cockpit = computeCockpitData(plan, { climateSummary: null });
      const rainTile = cockpit.tiles.find((t) => t.id === 'rain-odds');
      expect(rainTile?.valueText).toMatch(/^~\d+%$/);
      expect(rainTile?.subtext).toContain('Seasonal estimate');

      const weather = buildWeatherPanel(plan);
      expect(weather.querySelector('.ag1-seasonal-card')).not.toBeNull();
      expect(weather.querySelector('.ag3-headline')?.textContent).toContain('Seasonal outlook');
      await new Promise((resolve) => setTimeout(resolve, 10));
    } finally {
      (globalThis as Record<string, unknown>)['fetch'] = prevFetch;
      cleanup();
    }
  });

  it('renders B5 checklist progress bar with compatible count text', () => {
    const cleanup = installFakeDom();
    try {
      const panel = buildChecklistPanel(makeFixturePlan());
      expect(panel.querySelector('.checklist-progress-card')).not.toBeNull();
      expect(panel.querySelector('.checklist-progress-fill')).not.toBeNull();
      expect(panel.querySelector('.checklist-done-diya')).not.toBeNull();
      const text = panel.querySelector('.checklist-progress')?.textContent ?? '';
      expect(text).toContain('0 / 10');
      expect(text).toContain('0 of 10 done');
    } finally {
      cleanup();
    }
  });

  it('renders B1 Judge marksheet with distinction stamp and B2 Solo cricket scoreboard', () => {
    const cleanup = installFakeDom();
    try {
      const plan = makeFixturePlan();
      const baseInput: EventInput = { ...plan.input, city: undefined };
      const perfectPlan: FinalPlan = {
        ...plan,
        input: baseInput,
        schedule: baselineSchedule(baseInput),
        budget: baselineBudget(baseInput),
        checklist: baselineChecklist(baseInput),
        events: [],
      };
      const judge = JUDGE_TAB.build(perfectPlan);
      expect(judge.querySelector('.ag1-marksheet-board')?.textContent).toContain(
        'Encore Board of Planning · Marksheet',
      );
      expect(judge.querySelectorAll('.ag1-poster-num').length).toBeGreaterThanOrEqual(2);
      expect(judge.querySelector('.ag1-distinction-stamp')?.textContent).toBe(
        'Pass with distinction',
      );

      const naive = buildNaiveSoloPlan(plan.input);
      (globalThis as Record<string, unknown>)['sessionStorage'] = window.sessionStorage;
      window.sessionStorage.setItem(
        `encore:solo:${hashEventInput(plan.input)}`,
        JSON.stringify({ source: 'fallback', label: 'offline sample', ...naive }),
      );
      const solo = SOLO_TAB.build(plan);
      expect(solo.querySelectorAll('.ag1-cricket-score').length).toBe(2);
      expect(solo.querySelector('.ag1-ball-dot')).not.toBeNull();
      expect(solo.querySelector('.ag1-ball-wicket')).not.toBeNull();
      expect(solo.querySelector('.ag1-cricket-result')?.textContent).toContain('Trio won by');
    } finally {
      cleanup();
    }
  });
});
