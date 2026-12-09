import { describe, expect, it } from 'vitest';
import { EVENT } from '../../src/config';
import { checkArtifact, hasErrors } from '../../src/core/checks';
import { repairArtifact } from '../../src/core/repair';
import type { Artifact, EventInput } from '../../src/core/types';

const SAMPLE_INPUT: EventInput = {
  eventType: 'wedding',
  today: '2026-12-09',
  eventDate: '2027-02-22',
  budget: 600_000,
  guests: 150,
};

interface BrokenCase {
  readonly name: string;
  readonly input: EventInput;
  readonly broken: Artifact;
}

const BROKEN_ARTIFACTS: readonly BrokenCase[] = [
  {
    name: 'empty budget lines',
    input: SAMPLE_INPUT,
    broken: { workstream: 'budget', lines: [] },
  },
  {
    name: 'all-negative budget lines',
    input: SAMPLE_INPUT,
    broken: {
      workstream: 'budget',
      lines: [
        { category: 'Venue', amount: -50_000, note: 'bad' },
        { category: 'Catering', amount: -20_000, note: 'bad' },
      ],
    },
  },
  {
    name: 'over-budget with low catering, missing contingency, negative line and duplicates',
    input: SAMPLE_INPUT,
    broken: {
      workstream: 'budget',
      lines: [
        { category: 'Venue', amount: 450_000, note: 'Hall' },
        { category: 'venue', amount: 150_000, note: '' },
        { category: 'catering', amount: 40_000, note: '' },
        { category: 'Decor', amount: -10_000, note: 'Refund' },
        { category: '   ', amount: 5_000, note: 'Blank' },
      ],
    },
  },
  {
    name: 'zeroed other categories where catering and contingency lack notes and extra budget remains',
    input: { ...SAMPLE_INPUT, budget: 300_007 },
    broken: {
      workstream: 'budget',
      lines: [
        { category: 'Venue', amount: 0, note: '' },
        { category: 'Decor', amount: 0, note: 'Flowers' },
        { category: 'CONTINGENCY', amount: 1_000, note: '' },
      ],
    },
  },
  {
    name: 'only catering and contingency provided below floors (totalWeight === 0)',
    input: SAMPLE_INPUT,
    broken: {
      workstream: 'budget',
      lines: [
        { category: 'Catering', amount: 50_000, note: 'Snacks' },
        { category: 'Contingency', amount: 5_000, note: 'Buffer' },
      ],
    },
  },
  {
    name: 'more than maxBudgetLines categories with duplicate catering notes',
    input: SAMPLE_INPUT,
    broken: {
      workstream: 'budget',
      lines: Array.from({ length: 16 }, (_, i) => ({
        category: i < 2 ? 'Catering' : `Category ${String(i)}`,
        amount: 50_000,
        note: i === 1 ? 'Second note' : '',
      })),
    },
  },
  {
    name: 'empty schedule',
    input: SAMPLE_INPUT,
    broken: { workstream: 'schedule', items: [] },
  },
  {
    name: '1-day-away short-notice broken schedule tops up to ≥6 milestones',
    input: { ...SAMPLE_INPUT, eventDate: '2026-12-10' },
    broken: {
      workstream: 'schedule',
      items: [{ id: 's1', date: '2026-12-09', title: 'Rapid call', phase: 'planning' }],
    },
  },
  {
    name: '1-day-away short-notice broken checklist tops up to ≥10 tasks',
    input: { ...SAMPLE_INPUT, eventDate: '2026-12-10' },
    broken: {
      workstream: 'checklist',
      items: [{ id: 'c1', text: 'Quick venue call', dueDate: '2026-12-09' }],
    },
  },
  {
    name: 'schedule with past, future, malformed dates, duplicates, unordered phases and missing event day',
    input: SAMPLE_INPUT,
    broken: {
      workstream: 'schedule',
      items: [
        { id: '', date: '2027-05-01', title: 'Way too late', phase: 'booking' },
        { id: 's1', date: '2026-01-01', title: 'Way in the past', phase: 'planning' },
        { id: 's2', date: '2026-01-01', title: '  WAY IN THE PAST ', phase: 'booking' },
        { id: 's3', date: 'not-a-date', title: '   ', phase: 'planning' },
      ],
    },
  },
  {
    name: 'schedule with malformed event-day item and collision with baseline event-day title',
    input: SAMPLE_INPUT,
    broken: {
      workstream: 'schedule',
      items: [
        {
          id: 's1',
          date: '2026-12-20',
          title: 'Wedding day ceremonies & reception execution',
          phase: 'planning',
        },
      ],
    },
  },
  {
    name: 'schedule with bad date on event-day phase item',
    input: SAMPLE_INPUT,
    broken: {
      workstream: 'schedule',
      items: [{ id: '', date: 'bad-date', title: 'Main ceremony', phase: 'event-day' }],
    },
  },
  {
    name: 'oversized schedule (>20 items) still retains event-day milestone after capping',
    input: SAMPLE_INPUT,
    broken: {
      workstream: 'schedule',
      items: Array.from({ length: 24 }, (_, idx) => ({
        id: `s-${String(idx)}`,
        date: idx === 23 ? '2027-02-22' : '2027-01-10',
        title: `Unique milestone ${String(idx)}`,
        phase: idx === 23 ? ('event-day' as const) : ('booking' as const),
      })),
    },
  },
  {
    name: 'empty checklist',
    input: SAMPLE_INPUT,
    broken: { workstream: 'checklist', items: [] },
  },
  {
    name: 'checklist with past, future, bad dates, blank items and case-insensitive duplicates',
    input: SAMPLE_INPUT,
    broken: {
      workstream: 'checklist',
      items: [
        { id: '', text: 'Book caterer', dueDate: '2025-05-01' },
        { id: 'c2', text: '  BOOK   CATERER ', dueDate: '2027-01-10' },
        { id: 'c3', text: '   ', dueDate: '2027-01-10' },
        { id: 'c4', text: 'Send invites', dueDate: '2029-09-09' },
        { id: 'c5', text: 'Test sound system', dueDate: 'invalid-date' },
      ],
    },
  },
  {
    name: 'oversized checklist (>25 items) gets capped cleanly',
    input: SAMPLE_INPUT,
    broken: {
      workstream: 'checklist',
      items: Array.from({ length: 30 }, (_, idx) => ({
        id: '',
        text: `Checklist action ${String(idx)}`,
        dueDate: '2027-01-15',
      })),
    },
  },
];

describe('core/repair', () => {
  describe('table of broken artifacts', () => {
    for (const tc of BROKEN_ARTIFACTS) {
      it(`repairs "${tc.name}" so checkArtifact reports zero errors (and zero warnings)`, () => {
        const repaired = repairArtifact(tc.input, tc.broken);
        const issues = checkArtifact(tc.input, repaired);
        expect(hasErrors(issues)).toBe(false);
        expect(issues).toEqual([]);

        if (repaired.workstream === 'budget') {
          const sum = repaired.lines.reduce((acc, l) => acc + l.amount, 0);
          expect(sum).toBe(tc.input.budget);
          expect(repaired.lines.length).toBeLessThanOrEqual(EVENT.maxBudgetLines);
        }
        if (repaired.workstream === 'schedule') {
          expect(repaired.items.length).toBeLessThanOrEqual(EVENT.maxScheduleItems);
        }
        if (repaired.workstream === 'checklist') {
          expect(repaired.items.length).toBeLessThanOrEqual(EVENT.maxChecklistItems);
        }
      });
    }
  });

  it('handles unaffordable catering budgets proportionally without throwing and keeps exact sum', () => {
    const tightInput: EventInput = {
      ...SAMPLE_INPUT,
      budget: 50_000,
      guests: 200,
    };
    const broken: Artifact = {
      workstream: 'budget',
      lines: [
        { category: 'Venue', amount: 30_000, note: 'Room' },
        { category: 'Catering', amount: 10_000, note: 'Tea' },
      ],
    };
    const repaired = repairArtifact(tightInput, broken);
    expect(repaired.workstream).toBe('budget');
    if (repaired.workstream === 'budget') {
      const sum = repaired.lines.reduce((acc, l) => acc + l.amount, 0);
      expect(sum).toBe(tightInput.budget);
      expect(repaired.lines.every((l) => l.amount >= 0 && Number.isInteger(l.amount))).toBe(true);
      const issues = checkArtifact(tightInput, repaired);
      expect(issues.filter((i) => i.code !== 'CATERING_TOO_LOW')).toEqual([]);
    }
  });

  it('never throws even when EventInput itself has malformed dates or non-finite numbers', () => {
    const malformedInput: EventInput = {
      eventType: 'other',
      today: 'not-iso',
      eventDate: 'also-bad',
      budget: Number.NaN,
      guests: 0,
    };
    const repaired = repairArtifact(malformedInput, { workstream: 'schedule', items: [] });
    expect(repaired.workstream).toBe('schedule');
    if (repaired.workstream === 'schedule') {
      expect(repaired.items.length).toBeGreaterThanOrEqual(EVENT.minScheduleItems);
    }
  });
});
