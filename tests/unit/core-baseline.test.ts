import { describe, expect, it } from 'vitest';
import { EVENT } from '../../src/config';
import { baselineArtifact, baselineMastermind } from '../../src/core/baseline';
import { checkArtifact, hasErrors } from '../../src/core/checks';
import { addDays, isIsoDate } from '../../src/core/dates';
import type { EventInput, EventType, SchedulePhase } from '../../src/core/types';

const EVENT_TYPES: readonly EventType[] = [
  'wedding',
  'birthday',
  'conference',
  'corporate',
  'party',
  'meetup',
  'other',
];

const LEAD_TIMES = [0, 1, 5, 13, 14, 75, 1095] as const;
const PHASE_ORDER: Readonly<Record<SchedulePhase, number>> = {
  planning: 0,
  booking: 1,
  'final-week': 2,
  'event-day': 3,
};

function makeInput(
  eventType: EventType,
  leadDays: number,
  budget = 600_007,
  guests = 150,
): EventInput {
  const today = '2026-12-09';
  return {
    eventType,
    today,
    eventDate: addDays(today, leadDays),
    budget,
    guests,
  };
}

describe('core/baseline', () => {
  describe('baselineMastermind', () => {
    it('creates 3 workstream tasks mentioning exact lead days and rupees per guest', () => {
      const input = makeInput('wedding', 75, 600_000, 150);
      const plan = baselineMastermind(input);

      expect(plan.summary.length).toBeLessThanOrEqual(EVENT.maxTextChars);
      expect(plan.summary).toContain('75 days');
      expect(plan.summary).toContain('₹4,000');
      expect(plan.tasks.map((t) => t.workstream)).toEqual(['schedule', 'budget', 'checklist']);
      for (const task of plan.tasks) {
        expect(task.instructions).toContain('75 days');
        expect(task.instructions).toContain('₹4,000');
        expect(task.instructions.length).toBeLessThanOrEqual(EVENT.maxTextChars);
      }
    });
  });

  describe('baselineArtifact across all event types and 1-day to 3-year horizons', () => {
    for (const eventType of EVENT_TYPES) {
      for (const leadDays of LEAD_TIMES) {
        it(`produces valid schedule, exact budget and checklist for ${eventType} (${String(leadDays)}d out)`, () => {
          const input = makeInput(eventType, leadDays);

          const schedule = baselineArtifact(input, 'schedule');
          expect(schedule.workstream).toBe('schedule');
          expect(hasErrors(checkArtifact(input, schedule))).toBe(false);
          if (schedule.workstream === 'schedule') {
            expect(schedule.items.length).toBeGreaterThanOrEqual(EVENT.minScheduleItems);
            expect(schedule.items.length).toBeLessThanOrEqual(10);
            if (leadDays < EVENT.shortNoticeDays) {
              expect(schedule.items.length).toBe(6);
            } else {
              expect(schedule.items.length).toBe(9);
            }
            for (let i = 0; i < schedule.items.length; i++) {
              const item = schedule.items[i]!;
              expect(isIsoDate(item.date)).toBe(true);
              expect(item.date >= input.today).toBe(true);
              expect(item.date <= input.eventDate).toBe(true);
              expect(item.title.length).toBeLessThanOrEqual(EVENT.maxTextChars);
              if (i > 0) {
                const prev = schedule.items[i - 1]!;
                expect(item.date >= prev.date).toBe(true);
                expect(PHASE_ORDER[item.phase]).toBeGreaterThanOrEqual(PHASE_ORDER[prev.phase]);
              }
            }
            expect(schedule.items.some((i) => i.date === input.eventDate)).toBe(true);
          }

          const budget = baselineArtifact(input, 'budget');
          expect(budget.workstream).toBe('budget');
          if (budget.workstream === 'budget') {
            let sum = 0;
            for (const line of budget.lines) {
              expect(Number.isInteger(line.amount)).toBe(true);
              expect(line.amount).toBeGreaterThan(0);
              expect(line.note.length).toBeGreaterThan(0);
              expect(line.note.length).toBeLessThanOrEqual(EVENT.maxTextChars);
              sum += line.amount;
            }
            expect(sum).toBe(input.budget);
            const catering = budget.lines.find((l) => l.category === EVENT.cateringCategory);
            expect(catering?.note).toContain('per guest');
          }

          const checklist = baselineArtifact(input, 'checklist');
          expect(checklist.workstream).toBe('checklist');
          expect(hasErrors(checkArtifact(input, checklist))).toBe(false);
          if (checklist.workstream === 'checklist') {
            expect(checklist.items.length).toBeGreaterThanOrEqual(EVENT.minChecklistItems);
            expect(checklist.items.length).toBeLessThanOrEqual(14);
            for (const item of checklist.items) {
              expect(isIsoDate(item.dueDate)).toBe(true);
              expect(item.dueDate >= input.today).toBe(true);
              expect(item.dueDate <= input.eventDate).toBe(true);
              expect(item.text.length).toBeLessThanOrEqual(EVENT.maxTextChars);
            }
          }
        });
      }
    }

    it('includes signature event-specific milestone titles', () => {
      const weddingSched = baselineArtifact(makeInput('wedding', 75), 'schedule');
      const confSched = baselineArtifact(makeInput('conference', 75), 'schedule');
      if (weddingSched.workstream === 'schedule' && confSched.workstream === 'schedule') {
        expect(weddingSched.items.some((i) => i.title.includes('Book mehendi artist'))).toBe(true);
        expect(confSched.items.some((i) => i.title.includes('Open speaker CFP'))).toBe(true);
      }
    });
  });
});
