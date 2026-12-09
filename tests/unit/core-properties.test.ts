import { describe, expect, it } from 'vitest';
import { EVENT, MIN_CATERING_PER_GUEST } from '../../src/config';
import { baselineArtifact } from '../../src/core/baseline';
import {
  BUDGET_RULES,
  CHECKLIST_RULES,
  checkArtifact,
  hasErrors,
  INPUT_RULES,
  SCHEDULE_RULES,
} from '../../src/core/checks';
import { addDays } from '../../src/core/dates';
import { repairArtifact } from '../../src/core/repair';
import type { Artifact, EventInput, EventType } from '../../src/core/types';

const ALL_EVENT_TYPES: readonly EventType[] = [
  'wedding',
  'birthday',
  'conference',
  'corporate',
  'party',
  'meetup',
  'other',
];

const LEAD_HORIZONS = [0, 1, 7, 14, 75, 1095] as const;

interface ScaleScenario {
  readonly label: string;
  readonly budget: number;
  readonly guests: number;
}

const FEASIBLE_SCALES: readonly ScaleScenario[] = [
  {
    label: 'event minBudget (₹1,000) with 1 guest',
    budget: EVENT.minBudget,
    guests: EVENT.minGuests,
  },
  { label: 'tight feasible budget (₹2,50,000) with 150 guests', budget: 250_000, guests: 150 },
  { label: 'prime-rupee budget (₹6,00,013) with 150 guests', budget: 600_013, guests: 150 },
  {
    label: 'event maxBudget (₹10,00,00,000) with 10,000 maxGuests',
    budget: EVENT.maxBudget,
    guests: EVENT.maxGuests,
  },
];

function makeSeverelyBrokenArtifacts(): readonly Artifact[] {
  return [
    {
      workstream: 'schedule',
      items: [
        { id: '', date: '1999-01-01', title: 'Past duplicate', phase: 'booking' },
        { id: '', date: '2099-12-31', title: '  past DUPLICATE ', phase: 'planning' },
        { id: '', date: 'invalid', title: '', phase: 'final-week' },
      ],
    },
    {
      workstream: 'budget',
      lines: [
        { category: 'Venue', amount: 999_999_999, note: '' },
        { category: 'catering', amount: 1, note: '' },
        { category: 'CATERING', amount: 2, note: 'dup' },
        { category: 'Decor', amount: -500, note: 'neg' },
      ],
    },
    {
      workstream: 'checklist',
      items: [
        { id: '', text: 'Task A', dueDate: '1999-05-05' },
        { id: '', text: '  TASK a ', dueDate: '2099-05-05' },
        { id: '', text: '   ', dueDate: 'not-iso' },
      ],
    },
  ];
}

describe('core property invariants across event types, dates, budgets and guests', () => {
  it('exposes complete declarative rule tables matching every Devil’s Advocate check', () => {
    expect(BUDGET_RULES).toHaveLength(6);
    expect(SCHEDULE_RULES).toHaveLength(6);
    expect(CHECKLIST_RULES).toHaveLength(4);
    expect(INPUT_RULES).toHaveLength(2);
  });

  for (const eventType of ALL_EVENT_TYPES) {
    describe(`eventType="${eventType}"`, () => {
      for (const leadDays of LEAD_HORIZONS) {
        for (const scale of FEASIBLE_SCALES) {
          it(`baseline + repair pass all error rules and sum exactly (${String(leadDays)}d, ${scale.label})`, () => {
            const today = '2026-12-09';
            const minFeasible = Math.ceil(
              (MIN_CATERING_PER_GUEST[eventType] * scale.guests) / (1 - EVENT.minContingencyShare),
            );
            const budget = Math.max(scale.budget, minFeasible);
            const input: EventInput = {
              eventType,
              today,
              eventDate: addDays(today, leadDays),
              budget,
              guests: scale.guests,
            };

            for (const ws of ['schedule', 'budget', 'checklist'] as const) {
              const base = baselineArtifact(input, ws);
              const baseIssues = checkArtifact(input, base);
              expect(hasErrors(baseIssues)).toBe(false);
              expect(baseIssues).toEqual([]);
              if (base.workstream === 'budget') {
                const sum = base.lines.reduce((acc, l) => acc + l.amount, 0);
                expect(sum).toBe(input.budget);
              }
            }

            for (const broken of makeSeverelyBrokenArtifacts()) {
              const repaired = repairArtifact(input, broken);
              const repairedIssues = checkArtifact(input, repaired);
              expect(hasErrors(repairedIssues)).toBe(false);
              expect(repairedIssues).toEqual([]);
              if (repaired.workstream === 'budget') {
                const sum = repaired.lines.reduce((acc, l) => acc + l.amount, 0);
                expect(sum).toBe(input.budget);
              }
            }
          });
        }
      }
    });
  }

  it('maintains exact budget sum and non-negative lines at minBudget with 10,000 guests', () => {
    const today = '2026-12-09';
    for (const eventType of ALL_EVENT_TYPES) {
      const input: EventInput = {
        eventType,
        today,
        eventDate: today,
        budget: EVENT.minBudget,
        guests: EVENT.maxGuests,
      };
      const base = baselineArtifact(input, 'budget');
      const repaired = repairArtifact(input, { workstream: 'budget', lines: [] });
      for (const art of [base, repaired]) {
        if (art.workstream === 'budget') {
          expect(art.lines.reduce((a, l) => a + l.amount, 0)).toBe(EVENT.minBudget);
          expect(art.lines.every((l) => Number.isInteger(l.amount) && l.amount >= 0)).toBe(true);
        }
      }
      expect(hasErrors(checkArtifact(input, baselineArtifact(input, 'schedule')))).toBe(false);
      expect(hasErrors(checkArtifact(input, baselineArtifact(input, 'checklist')))).toBe(false);
    }
  });
});
