import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluateDateCheck, findHolidayClashes } from '../../src/core/ag1/date-check';
import type { EventInput, FinalPlan } from '../../src/core/types';
import { registerReplanHandler } from '../../src/ui/ag1/plan-store';
import { buildDateCheckPanel } from '../../src/ui/ag1/tab-date-check';
import { installFakeDom } from './ag1-dom-helper';

const DIWALI_INPUT: EventInput = {
  eventType: 'wedding',
  eventDate: '2027-10-29',
  budget: 800_000,
  guests: 200,
  city: 'Chennai',
  venue: 'outdoor',
  today: '2026-12-16',
};

const PLAN: FinalPlan = {
  input: DIWALI_INPUT,
  mastermind: { summary: 'Wedding', tasks: [] },
  schedule: [],
  budget: [],
  checklist: [],
  rounds: { schedule: 0, budget: 0, checklist: 0 },
  repaired: [],
  events: [],
  source: 'fallback',
};

describe('core/ag1/date-check', () => {
  it('detects Diwali clash within ±3 days and marks lunar dates approx.', () => {
    const clashes = findHolidayClashes('2027-10-28');
    expect(clashes.some((c) => c.holiday.name === 'Diwali' && c.holiday.approx)).toBe(true);
  });

  it('flags Chennai NE monsoon in October and high demand on Diwali', () => {
    const report = evaluateDateCheck(DIWALI_INPUT);
    expect(report.demandLevel).toBe('high');
    expect(report.seasonalNotes.some((n) => n.includes('Monsoon season in Chennai'))).toBe(true);
    expect(report.betterDates).toHaveLength(3);
    expect(report.betterDates.every((d) => d.date >= DIWALI_INPUT.today)).toBe(true);
  });

  it('detects board exam season in March and clean weekday demand', () => {
    const report = evaluateDateCheck({
      ...DIWALI_INPUT,
      eventDate: '2027-03-17',
      city: 'Hyderabad',
    });
    expect(report.seasonalNotes.some((n) => n.includes('Board exam'))).toBe(true);
    expect(report.isWeekend).toBe(false);
  });

  it('handles blank city override, low weekday demand, same-day today floor, and semester exam months', () => {
    const low = evaluateDateCheck(
      { ...DIWALI_INPUT, eventDate: '2026-12-16', city: undefined, venue: 'indoor' },
      '   ',
    );
    expect(low.city).toBe('Hyderabad');
    expect(low.seasonalNotes.some((n) => n.includes('semester exam'))).toBe(true);
    expect(low.betterDates.every((d) => d.date >= DIWALI_INPUT.today)).toBe(true);

    const juneWeekday = evaluateDateCheck({
      ...DIWALI_INPUT,
      eventDate: '2027-06-16',
      city: 'Pune',
      venue: 'indoor',
    });
    expect(juneWeekday.demandLevel).toBe('low');

    const longWeekend = evaluateDateCheck({
      ...DIWALI_INPUT,
      eventDate: '2026-10-03',
      city: 'Pune',
      venue: 'indoor',
    });
    expect(longWeekend.demandLevel).toBe('high');

    const peakWeddingWeekday = evaluateDateCheck({
      ...DIWALI_INPUT,
      eventDate: '2027-01-20',
      city: 'Pune',
      venue: 'indoor',
    });
    expect(peakWeddingWeekday.demandLevel).toBe('moderate');

    const sundayEvent = evaluateDateCheck({
      ...DIWALI_INPUT,
      eventDate: '2027-02-14',
      city: 'Hyderabad',
      venue: 'outdoor',
    });
    expect(sundayEvent.isWeekend).toBe(true);

    const juneSaturday = evaluateDateCheck({
      ...DIWALI_INPUT,
      eventDate: '2027-06-19',
      city: 'Pune',
      venue: 'indoor',
    });
    expect(juneSaturday.demandLevel).toBe('moderate');
    expect(juneSaturday.demandNote).toContain('Standard weekend demand');
  });
});

describe('ui/ag1/tab-date-check', () => {
  let restoreDom: (() => void) | null = null;

  afterEach(() => {
    registerReplanHandler(null);
    restoreDom?.();
    restoreDom = null;
  });

  it('renders clashes, seasonal notes, and triggers replan on Use this date', () => {
    restoreDom = installFakeDom();
    const replan = vi.fn();
    registerReplanHandler(replan);
    const panel = buildDateCheckPanel(PLAN);
    expect(panel.textContent).toContain('Diwali (approx.)');
    expect(panel.textContent).toContain('3 Better Nearby Dates');
    const btns = panel.querySelectorAll('.ag1-use-date-btn');
    expect(btns).toHaveLength(3);
    (btns[0] as HTMLButtonElement).click();
    expect(replan).toHaveBeenCalledTimes(1);
  });
});
