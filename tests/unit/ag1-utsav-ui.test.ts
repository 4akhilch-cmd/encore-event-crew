import { describe, expect, it } from 'vitest';
import type { EventInput, FinalPlan } from '../../src/core/types';
import { JUDGE_TAB } from '../../src/ui/ag1/tab-judge';
import { SOLO_TAB } from '../../src/ui/ag1/tab-solo';
import { buildChecklistPanel } from '../../src/ui/tab-checklist-trail';
import { buildBudgetPanel, buildSchedulePanel } from '../../src/ui/tab-schedule-budget';
import { installFakeDom } from './ag1-dom-helper';

function makeFixturePlan(): FinalPlan {
  const input: EventInput = {
    eventType: 'wedding',
    eventDate: '2027-02-14',
    today: '2026-12-16',
    guests: 200,
    budgetInr: 800_000,
    city: 'Hyderabad',
    venue: 'outdoor',
    startTime: '18:00',
  };
  return {
    input,
    schedule: [
      { id: 's1', date: '2026-12-20', title: 'Shortlist venues', phase: 'planning' },
      { id: 's2', date: '2027-01-10', title: 'Book caterer', phase: 'booking' },
      { id: 's3', date: '2027-02-10', title: 'Confirm sound', phase: 'final-week' },
      { id: 's4', date: '2027-02-14', title: 'Ceremony & reception', phase: 'event-day' },
    ],
    budget: [
      { id: 'b1', category: 'Catering & Food', amount: 360_000, note: 'Veg + non-veg' },
      { id: 'b2', category: 'Venue Rental', amount: 220_000, note: 'Lawn' },
      { id: 'b3', category: 'Decor & Lighting', amount: 120_000, note: 'Marigold' },
      { id: 'b4', category: 'Contingency', amount: 100_000, note: '12.5%' },
    ],
    checklist: [
      { id: 'c1', text: 'Sign venue contract', dueDate: '2026-12-22', owner: 'Host' },
      { id: 'c2', text: 'Book photography', dueDate: '2027-01-15', owner: 'Host' },
    ],
    events: [
      {
        id: 'e1',
        round: 1,
        workstream: 'budget',
        agent: 'devils-advocate',
        kind: 'reject',
        summary: 'Over budget',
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
        id: 'e2',
        round: 2,
        workstream: 'budget',
        agent: 'workhorse',
        kind: 'revise',
        summary: 'Trimmed decor',
        issues: [],
      },
    ],
    repaired: [],
    finalIssues: [],
    rounds: 2,
    summary: 'Fixture plan',
  };
}

describe('Utsav R6 B1-B4 result tabs', () => {
  it('renders B1 schedule timeline with marigold beads, phase pills, date chips, and event-day card', () => {
    const cleanup = installFakeDom();
    try {
      const panel = buildSchedulePanel(makeFixturePlan().schedule);
      expect(panel.className).toContain('ag1-utsav-schedule');
      expect(panel.querySelector('.ag1-marigold-timeline')).not.toBeNull();
      expect(panel.querySelector('.ag1-tl-item')).not.toBeNull();
      expect(panel.querySelector('.ag1-phase-planning')).not.toBeNull();
      expect(panel.querySelector('.ag1-date-chip')).not.toBeNull();
      expect(panel.querySelector('.ag1-event-day-card')).not.toBeNull();
      expect(panel.querySelector('.ag1-toran-mini')).not.toBeNull();
    } finally {
      cleanup();
    }
  });

  it('renders B2 budget stat cards, Utsav category bars, and market check source links', () => {
    const cleanup = installFakeDom();
    try {
      const panel = buildBudgetPanel(makeFixturePlan());
      expect(panel.querySelectorAll('.insight-item').length).toBe(3);
      expect(panel.querySelector('.ag1-utsav-bar-0')).not.toBeNull();
      expect(panel.querySelector('.ag1-market-card')).not.toBeNull();
      expect(panel.querySelector('.ag1-source-link')).not.toBeNull();
    } finally {
      cleanup();
    }
  });

  it('renders B3 checklist progress bar with compatible count text', () => {
    const cleanup = installFakeDom();
    try {
      const panel = buildChecklistPanel(makeFixturePlan());
      expect(panel.querySelector('.checklist-progress-card')).not.toBeNull();
      expect(panel.querySelector('.checklist-progress-fill')).not.toBeNull();
      const text = panel.querySelector('.checklist-progress')?.textContent ?? '';
      expect(text).toContain('0 / 2');
      expect(text).toContain('0 of 2 done');
    } finally {
      cleanup();
    }
  });

  it('renders B4 Judge big numbers and Solo tab mount', () => {
    const cleanup = installFakeDom();
    try {
      const plan = makeFixturePlan();
      const judge = JUDGE_TAB.build(plan);
      const nums = judge.querySelectorAll('.ag1-judge-big-num');
      expect(nums.length).toBe(2);
      expect(judge.querySelector('.ag1-judge-story')?.textContent).toContain('→ Final');
      const solo = SOLO_TAB.build(plan);
      expect(solo.querySelector('.ag1-solo-run')?.textContent).toContain('Run the same brief');
    } finally {
      cleanup();
    }
  });
});
