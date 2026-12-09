import { describe, expect, it } from 'vitest';
import { baselineArtifact } from '../../src/core/baseline';
import {
  checkArtifact,
  checkBudgetDuplicateCategory,
  checkBudgetEmpty,
  checkBudgetNegative,
  checkBudgetSumMismatch,
  checkCateringTooLow,
  checkChecklistDueAfterEvent,
  checkChecklistDuplicate,
  checkChecklistInPast,
  checkChecklistTooShort,
  checkInput,
  checkLowBudgetPerGuest,
  checkNoContingency,
  checkScheduleAfterEvent,
  checkScheduleBadDate,
  checkScheduleInPast,
  checkScheduleNoEventDay,
  checkScheduleTooShort,
  checkScheduleUnordered,
  checkShortNotice,
  hasErrors,
} from '../../src/core/checks';
import type { BudgetLine, ChecklistItem, EventInput, ScheduleItem } from '../../src/core/types';

const SAMPLE_INPUT: EventInput = {
  eventType: 'wedding',
  today: '2026-12-09',
  eventDate: '2027-02-22',
  budget: 600_000,
  guests: 150,
};

const VALID_BUDGET: readonly BudgetLine[] = [
  { category: 'Venue', amount: 180_000, note: 'Hall' },
  { category: 'Catering', amount: 210_000, note: '₹1,400 per guest' },
  { category: 'Decor', amount: 150_000, note: 'Florals' },
  { category: 'Contingency', amount: 60_000, note: '10% buffer' },
];

const VALID_SCHEDULE: readonly ScheduleItem[] = [
  { id: 's1', date: '2026-12-09', title: 'Kickoff', phase: 'planning' },
  { id: 's2', date: '2026-12-22', title: 'Shortlist venues', phase: 'planning' },
  { id: 's3', date: '2027-01-05', title: 'Book venue', phase: 'booking' },
  { id: 's4', date: '2027-01-25', title: 'Confirm caterer', phase: 'booking' },
  { id: 's5', date: '2027-02-15', title: 'Lock headcount', phase: 'final-week' },
  { id: 's6', date: '2027-02-22', title: 'Wedding day', phase: 'event-day' },
];

const VALID_CHECKLIST: readonly ChecklistItem[] = Array.from({ length: 10 }, (_, idx) => ({
  id: `c${String(idx + 1)}`,
  text: `Wedding task number ${String(idx + 1)}`,
  dueDate: '2027-01-15',
}));

describe('core/checks', () => {
  describe('budget rules', () => {
    it('BUDGET_EMPTY: passes non-empty lines and fails empty lines', () => {
      expect(checkBudgetEmpty(VALID_BUDGET)).toBeNull();
      const issue = checkBudgetEmpty([]);
      expect(issue?.code).toBe('BUDGET_EMPTY');
      expect(issue?.severity).toBe('error');
    });

    it('BUDGET_NEGATIVE: passes non-negative lines and fails negative or NaN amounts', () => {
      expect(checkBudgetNegative(VALID_BUDGET)).toBeNull();
      const neg = checkBudgetNegative([
        ...VALID_BUDGET,
        { category: 'Decor', amount: -5_000, note: 'bad' },
      ]);
      expect(neg?.code).toBe('BUDGET_NEGATIVE');
      expect(neg?.severity).toBe('error');
      expect(neg?.message).toContain('-₹5,000');

      const nanIssue = checkBudgetNegative([
        { category: 'Decor', amount: Number.NaN, note: 'bad' },
      ]);
      expect(nanIssue?.code).toBe('BUDGET_NEGATIVE');
    });

    it('BUDGET_SUM_MISMATCH: passes within tolerance and fails over/under with en-IN ₹ diff', () => {
      expect(checkBudgetSumMismatch(SAMPLE_INPUT, VALID_BUDGET)).toBeNull();
      expect(checkBudgetSumMismatch(SAMPLE_INPUT, [])).toBeNull();

      const overLines: readonly BudgetLine[] = [
        ...VALID_BUDGET.slice(0, 3),
        { category: 'Contingency', amount: 102_000, note: 'extra' },
      ];
      const over = checkBudgetSumMismatch(SAMPLE_INPUT, overLines);
      expect(over?.code).toBe('BUDGET_SUM_MISMATCH');
      expect(over?.severity).toBe('error');
      expect(over?.message).toBe('Budget adds up to ₹6,42,000 — ₹42,000 over your ₹6,00,000.');

      const underLines: readonly BudgetLine[] = [
        ...VALID_BUDGET.slice(0, 3),
        { category: 'Contingency', amount: 30_000, note: 'low' },
      ];
      const under = checkBudgetSumMismatch(SAMPLE_INPUT, underLines);
      expect(under?.code).toBe('BUDGET_SUM_MISMATCH');
      expect(under?.message).toContain('₹30,000 under your ₹6,00,000');

      const nonFinite = checkBudgetSumMismatch(SAMPLE_INPUT, [
        { category: 'Venue', amount: Number.POSITIVE_INFINITY, note: 'inf' },
      ]);
      expect(nonFinite?.code).toBe('BUDGET_SUM_MISMATCH');
    });

    it('CATERING_TOO_LOW: passes adequate catering and fails low catering with per-guest figure', () => {
      expect(checkCateringTooLow(SAMPLE_INPUT, VALID_BUDGET)).toBeNull();
      expect(checkCateringTooLow(SAMPLE_INPUT, [])).toBeNull();

      const low = checkCateringTooLow(SAMPLE_INPUT, [
        { category: 'Venue', amount: 480_000, note: 'Hall' },
        { category: 'Catering', amount: 60_000, note: 'Food' },
        { category: 'Contingency', amount: 60_000, note: 'Buffer' },
      ]);
      expect(low?.code).toBe('CATERING_TOO_LOW');
      expect(low?.severity).toBe('error');
      expect(low?.message).toContain('₹400 per guest');
      expect(low?.message).toContain('₹800 per guest');
    });

    it('NO_CONTINGENCY: passes ≥5% reserve and fails <5% or missing contingency', () => {
      expect(checkNoContingency(SAMPLE_INPUT, VALID_BUDGET)).toBeNull();
      expect(checkNoContingency(SAMPLE_INPUT, [])).toBeNull();

      const low = checkNoContingency(SAMPLE_INPUT, [
        { category: 'Venue', amount: 378_000, note: 'Hall' },
        { category: 'Catering', amount: 210_000, note: 'Food' },
        { category: 'Contingency', amount: 12_000, note: '2%' },
      ]);
      expect(low?.code).toBe('NO_CONTINGENCY');
      expect(low?.severity).toBe('error');
      expect(low?.message).toContain('(2%)');

      const zeroBudgetInput: EventInput = { ...SAMPLE_INPUT, budget: 0 };
      expect(
        checkNoContingency(zeroBudgetInput, [{ category: 'Contingency', amount: -10, note: 'neg' }])
          ?.code,
      ).toBe('NO_CONTINGENCY');
    });

    it('BUDGET_DUPLICATE_CATEGORY: passes distinct categories and warns on duplicates', () => {
      expect(checkBudgetDuplicateCategory(VALID_BUDGET)).toBeNull();
      const dup = checkBudgetDuplicateCategory([
        ...VALID_BUDGET,
        { category: '  catering ', amount: 10_000, note: 'extra' },
      ]);
      expect(dup?.code).toBe('BUDGET_DUPLICATE_CATEGORY');
      expect(dup?.severity).toBe('warning');
    });
  });

  describe('schedule rules', () => {
    it('SCHEDULE_TOO_SHORT: passes ≥6 items and fails fewer', () => {
      expect(checkScheduleTooShort(VALID_SCHEDULE)).toBeNull();
      const oneItem = checkScheduleTooShort([VALID_SCHEDULE[0]!]);
      expect(oneItem?.code).toBe('SCHEDULE_TOO_SHORT');
      expect(oneItem?.severity).toBe('error');
      expect(oneItem?.message).toContain('1 milestone ');
      expect(checkScheduleTooShort(VALID_SCHEDULE.slice(0, 5))?.message).toContain('5 milestones');
    });

    it('SCHEDULE_BAD_DATE: passes valid ISO dates and fails malformed dates', () => {
      expect(checkScheduleBadDate(VALID_SCHEDULE)).toBeNull();
      const bad = checkScheduleBadDate([
        ...VALID_SCHEDULE,
        { id: 's5', date: '2027-02-30', title: 'Impossible day', phase: 'booking' },
      ]);
      expect(bad?.code).toBe('SCHEDULE_BAD_DATE');
      expect(bad?.severity).toBe('error');
    });

    it('SCHEDULE_IN_PAST: passes dates ≥ today and fails dates < today', () => {
      expect(checkScheduleInPast(SAMPLE_INPUT, VALID_SCHEDULE)).toBeNull();
      const past = checkScheduleInPast(SAMPLE_INPUT, [
        { id: 's0', date: '2026-12-01', title: 'Early call', phase: 'planning' },
        ...VALID_SCHEDULE,
      ]);
      expect(past?.code).toBe('SCHEDULE_IN_PAST');
      expect(past?.severity).toBe('error');
    });

    it('SCHEDULE_AFTER_EVENT: passes dates ≤ eventDate and fails dates > eventDate', () => {
      expect(checkScheduleAfterEvent(SAMPLE_INPUT, VALID_SCHEDULE)).toBeNull();
      const late = checkScheduleAfterEvent(SAMPLE_INPUT, [
        ...VALID_SCHEDULE,
        { id: 's9', date: '2027-03-01', title: 'Late wrap', phase: 'event-day' },
      ]);
      expect(late?.code).toBe('SCHEDULE_AFTER_EVENT');
      expect(late?.severity).toBe('error');
    });

    it('SCHEDULE_UNORDERED: passes sorted dates and warns on out-of-order dates', () => {
      expect(checkScheduleUnordered(VALID_SCHEDULE)).toBeNull();
      const unordered = checkScheduleUnordered([
        VALID_SCHEDULE[0]!,
        { id: 'bad', date: 'not-iso', title: 'Skipped by order check', phase: 'booking' },
        VALID_SCHEDULE[2]!,
        VALID_SCHEDULE[1]!,
        VALID_SCHEDULE[3]!,
      ]);
      expect(unordered?.code).toBe('SCHEDULE_UNORDERED');
      expect(unordered?.severity).toBe('warning');
    });

    it('SCHEDULE_NO_EVENT_DAY: passes when eventDate is present and fails when missing', () => {
      expect(checkScheduleNoEventDay(SAMPLE_INPUT, VALID_SCHEDULE)).toBeNull();
      const missing = checkScheduleNoEventDay(SAMPLE_INPUT, VALID_SCHEDULE.slice(0, 5));
      expect(missing?.code).toBe('SCHEDULE_NO_EVENT_DAY');
      expect(missing?.severity).toBe('error');
    });
  });

  describe('checklist rules', () => {
    it('CHECKLIST_TOO_SHORT: passes ≥10 items and fails fewer', () => {
      expect(checkChecklistTooShort(VALID_CHECKLIST)).toBeNull();
      expect(checkChecklistTooShort([VALID_CHECKLIST[0]!])?.message).toContain('1 item ');
      const short = checkChecklistTooShort(VALID_CHECKLIST.slice(0, 9));
      expect(short?.code).toBe('CHECKLIST_TOO_SHORT');
      expect(short?.severity).toBe('error');
    });

    it('CHECKLIST_IN_PAST: passes due dates ≥ today and fails past or malformed dates', () => {
      expect(checkChecklistInPast(SAMPLE_INPUT, VALID_CHECKLIST)).toBeNull();
      const past = checkChecklistInPast(SAMPLE_INPUT, [
        { id: 'c0', text: 'Old task', dueDate: '2026-11-30' },
        ...VALID_CHECKLIST,
      ]);
      expect(past?.code).toBe('CHECKLIST_IN_PAST');
      expect(past?.severity).toBe('error');

      const invalid = checkChecklistInPast(SAMPLE_INPUT, [
        { id: 'cbad', text: 'Broken date task', dueDate: 'tomorrow' },
      ]);
      expect(invalid?.code).toBe('CHECKLIST_IN_PAST');
      expect(invalid?.message).toContain('invalid due date');
    });

    it('CHECKLIST_DUE_AFTER_EVENT: passes due dates ≤ eventDate and fails later due dates', () => {
      expect(checkChecklistDueAfterEvent(SAMPLE_INPUT, VALID_CHECKLIST)).toBeNull();
      const late = checkChecklistDueAfterEvent(SAMPLE_INPUT, [
        ...VALID_CHECKLIST,
        { id: 'c9', text: 'Pay caterer late', dueDate: '2027-03-10' },
      ]);
      expect(late?.code).toBe('CHECKLIST_DUE_AFTER_EVENT');
      expect(late?.severity).toBe('error');
    });

    it('CHECKLIST_DUPLICATE: passes unique tasks and warns on case-insensitive duplicates', () => {
      expect(checkChecklistDuplicate(VALID_CHECKLIST)).toBeNull();
      const dup = checkChecklistDuplicate([
        ...VALID_CHECKLIST,
        { id: 'c9', text: '  WEDDING TASK   number 1 ', dueDate: '2027-01-20' },
      ]);
      expect(dup?.code).toBe('CHECKLIST_DUPLICATE');
      expect(dup?.severity).toBe('warning');
    });
  });

  describe('input rules, checkArtifact and hasErrors', () => {
    it('SHORT_NOTICE: passes ≥14 days and warns under 14 days', () => {
      expect(checkShortNotice(SAMPLE_INPUT)).toBeNull();
      expect(checkShortNotice({ ...SAMPLE_INPUT, eventDate: 'bad-date' })).toBeNull();

      const oneDay = checkShortNotice({ ...SAMPLE_INPUT, eventDate: '2026-12-10' });
      expect(oneDay?.code).toBe('SHORT_NOTICE');
      expect(oneDay?.severity).toBe('warning');
      expect(oneDay?.message).toContain('1 day ');

      const fiveDays = checkShortNotice({ ...SAMPLE_INPUT, eventDate: '2026-12-14' });
      expect(fiveDays?.message).toContain('5 days');
    });

    it('LOW_BUDGET_PER_GUEST: passes comfortable per-guest budget and warns when tight', () => {
      expect(checkLowBudgetPerGuest(SAMPLE_INPUT)).toBeNull();
      const tight = checkLowBudgetPerGuest({ ...SAMPLE_INPUT, budget: 150_000, guests: 150 });
      expect(tight?.code).toBe('LOW_BUDGET_PER_GUEST');
      expect(tight?.severity).toBe('warning');
      expect(tight?.message).toContain('₹1,000 per guest');
    });

    it('checkInput aggregates input warnings and hasErrors distinguishes errors from warnings', () => {
      expect(checkInput(SAMPLE_INPUT)).toEqual([]);
      const warnings = checkInput({
        ...SAMPLE_INPUT,
        eventDate: '2026-12-12',
        budget: 120_000,
      });
      expect(warnings.map((w) => w.code)).toEqual(['SHORT_NOTICE', 'LOW_BUDGET_PER_GUEST']);
      expect(hasErrors(warnings)).toBe(false);
    });

    it('checkArtifact approves every baselineArtifact workstream with zero issues', () => {
      for (const ws of ['schedule', 'budget', 'checklist'] as const) {
        const artifact = baselineArtifact(SAMPLE_INPUT, ws);
        const issues = checkArtifact(SAMPLE_INPUT, artifact);
        expect(issues).toEqual([]);
        expect(hasErrors(issues)).toBe(false);
      }
    });

    it('hasErrors returns true when at least one error issue is present', () => {
      const issues = checkArtifact(SAMPLE_INPUT, { workstream: 'budget', lines: [] });
      expect(hasErrors(issues)).toBe(true);
    });
  });
});
