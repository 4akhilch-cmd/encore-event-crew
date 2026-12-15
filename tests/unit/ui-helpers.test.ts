import { describe, expect, it } from 'vitest';
import type { AgentEvent, EventInput, FinalPlan } from '../../src/core/types';
import { extractArgumentThreads } from '../../src/ui/agent-arguments';
import { buildIcs, buildPlanText } from '../../src/ui/export';
import { validateEventForm } from '../../src/ui/form-validate';
import {
  addDaysIso,
  addYearsIso,
  daysBetweenIso,
  formatEventType,
  formatIsoDate,
  formatRupees,
  hashEventInput,
  toLocalIsoDate,
} from '../../src/ui/format';
import { classifyChecklistDue, computeBudgetInsights } from '../../src/ui/insights';
import { decodePlanHash, encodePlanHash } from '../../src/ui/share';

const SAMPLE_INPUT: EventInput = {
  eventType: 'wedding',
  eventDate: '2027-02-22',
  budget: 600_000,
  guests: 150,
  today: '2026-12-09',
  notes: 'Outdoor evening reception',
};

const SAMPLE_PLAN: FinalPlan = {
  input: SAMPLE_INPUT,
  mastermind: { summary: 'Three parallel workstreams.', tasks: [] },
  schedule: [
    { id: 's1', date: '2026-12-15', title: 'Book venue, catering; lock menu', phase: 'planning' },
    { id: 's2', date: '2027-02-22', title: 'Wedding day', phase: 'event-day' },
  ],
  budget: [
    { category: 'Venue', amount: 150_000, note: 'Lawn + hall' },
    { category: 'Catering', amount: 210_000, note: '150 guests' },
    { category: 'Decor', amount: 204_000, note: 'Lighting and stage' },
    { category: 'Contingency', amount: 36_000, note: '6% reserve' },
  ],
  checklist: [
    { id: 'c1', text: 'Confirm guest list', dueDate: '2026-12-20' },
    { id: 'c2', text: 'Finalise caterer', dueDate: '2027-01-15' },
  ],
  rounds: { schedule: 0, budget: 1, checklist: 0 },
  repaired: [],
  events: [],
  source: 'ai',
};

describe('ui/format', () => {
  it('formats rupees using en-IN grouping and handles negatives', () => {
    expect(formatRupees(600_000)).toBe('₹6,00,000');
    expect(formatRupees(42_000)).toBe('₹42,000');
    expect(formatRupees(12_345_678)).toBe('₹1,23,45,678');
    expect(formatRupees(-5_000)).toBe('-₹5,000');
  });

  it('formats event types and ISO dates', () => {
    expect(formatEventType('wedding')).toBe('Wedding');
    expect(formatEventType('corporate')).toBe('Corporate event');
    expect(formatIsoDate('2027-02-22')).toContain('2027');
    expect(formatIsoDate('not-a-date')).toBe('not-a-date');
  });

  it('delegates date arithmetic to core/dates and handles invalid inputs safely', () => {
    expect(addDaysIso('2026-02-30', 5)).toBe('2026-02-30');
    expect(addDaysIso('2026-12-09', 75)).toBe('2027-02-22');
    expect(addYearsIso('2026-12-09', 3)).toBe('2029-12-09');
    expect(addYearsIso('invalid', 3)).toBe('invalid');
    expect(daysBetweenIso('2026-12-09', '2027-02-22')).toBe(75);
    expect(daysBetweenIso('bad', '2027-02-22')).toBe(0);
    expect(toLocalIsoDate(new Date(2026, 11, 9))).toBe('2026-12-09');
  });

  it('produces stable deterministic hashes for event inputs', () => {
    expect(hashEventInput(SAMPLE_INPUT)).toBe(hashEventInput({ ...SAMPLE_INPUT }));
    expect(hashEventInput(SAMPLE_INPUT)).not.toBe(hashEventInput({ ...SAMPLE_INPUT, guests: 151 }));
  });
});

describe('ui/export', () => {
  it('builds a valid RFC 5545 .ics calendar with escaped all-day VEVENTs', () => {
    const ics = buildIcs(SAMPLE_PLAN);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('DTSTART;VALUE=DATE:20261215\r\n');
    expect(ics).toContain('DTEND;VALUE=DATE:20261216\r\n');
    expect(ics).toContain('SUMMARY:Book venue\\, catering\\; lock menu\r\n');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('builds a clean plain-text export with schedule, budget total, and checklist', () => {
    const text = buildPlanText(SAMPLE_PLAN);
    expect(text).toContain('ENCORE EVENT PLAN — WEDDING');
    expect(text).toContain('Total: ₹6,00,000');
    expect(text).toContain('[ ] Confirm guest list');
  });
});

describe('ui/form-validate', () => {
  it('accepts valid event input within EVENT bounds', () => {
    const res = validateEventForm(
      {
        eventType: 'wedding',
        eventDate: '2027-02-22',
        budget: '600000',
        guests: '150',
        notes: 'Evening outdoor reception',
      },
      '2026-12-09',
    );
    expect(res.errors).toEqual({});
    expect(res.input?.budget).toBe(600_000);
  });

  it('reports field-specific errors for out-of-range and missing values', () => {
    const res = validateEventForm(
      {
        eventType: 'invalid',
        eventDate: '2025-01-01',
        budget: '500',
        guests: '0',
        notes: 'x'.repeat(301),
      },
      '2026-12-09',
    );
    expect(res.input).toBeNull();
    expect(res.errors.eventType).toBeTruthy();
    expect(res.errors.eventDate).toBeTruthy();
    expect(res.errors.budget).toBeTruthy();
    expect(res.errors.guests).toBeTruthy();
    expect(res.errors.notes).toBeTruthy();
  });

  it('validates optional city, venue, and startTime fields', () => {
    const ok = validateEventForm(
      {
        eventType: 'wedding',
        eventDate: '2027-02-22',
        budget: '600000',
        guests: '150',
        notes: '',
        city: '  Hyderabad  ',
        venue: 'outdoor',
        startTime: '18:00',
      },
      '2026-12-09',
    );
    expect(ok.errors).toEqual({});
    expect(ok.input?.city).toBe('Hyderabad');
    expect(ok.input?.venue).toBe('outdoor');
    expect(ok.input?.startTime).toBe('18:00');

    const bad = validateEventForm(
      {
        eventType: 'wedding',
        eventDate: '2027-02-22',
        budget: '600000',
        guests: '150',
        notes: '',
        city: 'Hyd_99',
        venue: 'garden',
        startTime: '99:99',
      },
      '2026-12-09',
    );
    expect(bad.input).toBeNull();
    expect(bad.errors.city).toBeTruthy();
    expect(bad.errors.venue).toBeTruthy();
    expect(bad.errors.startTime).toBeTruthy();
  });
});

describe('ui/share', () => {
  it('round-trips valid EventInput including Unicode notes and optional fields via #plan= hash', () => {
    const inputWithExtras: EventInput = {
      ...SAMPLE_INPUT,
      notes: 'Sangeet ₹6L — 150 guests',
      city: 'Hyderabad',
      venue: 'outdoor',
      startTime: '18:00',
    };
    const hash = encodePlanHash(inputWithExtras);
    expect(hash.startsWith('#plan=')).toBe(true);
    expect(decodePlanHash(hash, '2026-12-09')).toEqual(inputWithExtras);
  });

  it('still loads legacy #plan= links without city, venue, or startTime', () => {
    const legacyHash = encodePlanHash(SAMPLE_INPUT);
    expect(decodePlanHash(legacyHash, '2026-12-09')).toEqual(SAMPLE_INPUT);
  });

  it('returns null for missing, malformed, or out-of-bounds share hashes', () => {
    expect(decodePlanHash('', '2026-12-09')).toBeNull();
    expect(decodePlanHash('#other=123', '2026-12-09')).toBeNull();
    expect(decodePlanHash('#plan=%%%not-base64%%%', '2026-12-09')).toBeNull();
    const outOfBounds = encodePlanHash({ ...SAMPLE_INPUT, budget: 10 });
    expect(decodePlanHash(outOfBounds, '2026-12-09')).toBeNull();
  });
});

describe('ui/insights', () => {
  it('computes per-guest cost, contingency percentage, and largest category', () => {
    const insights = computeBudgetInsights(SAMPLE_PLAN);
    expect(insights.total).toBe(600_000);
    expect(insights.perGuest).toBe(4_000);
    expect(insights.contingencyPct).toBeCloseTo(6, 1);
    expect(insights.largestCategory).toBe('Catering');
    expect(insights.largestPct).toBeCloseTo(35, 1);
  });

  it('classifies checklist due dates as overdue, soon (<=7d), or upcoming', () => {
    expect(classifyChecklistDue('2026-12-08', '2026-12-09')).toEqual({
      urgency: 'overdue',
      badgeText: 'Overdue',
    });
    expect(classifyChecklistDue('2026-12-09', '2026-12-09')).toEqual({
      urgency: 'soon',
      badgeText: 'Due today',
    });
    expect(classifyChecklistDue('2026-12-10', '2026-12-09')).toEqual({
      urgency: 'soon',
      badgeText: 'Due in 1 day',
    });
    expect(classifyChecklistDue('2026-12-16', '2026-12-09')).toEqual({
      urgency: 'soon',
      badgeText: 'Due in 7 days',
    });
    expect(classifyChecklistDue('2026-12-20', '2026-12-09')).toEqual({
      urgency: 'upcoming',
      badgeText: null,
    });
    expect(classifyChecklistDue('invalid', '2026-12-09')).toEqual({
      urgency: 'upcoming',
      badgeText: null,
    });
  });
});

describe('ui/agent-arguments', () => {
  it('pairs rejections with subsequent revisions and repairs per workstream', () => {
    const events: AgentEvent[] = [
      {
        agent: 'devils-advocate',
        kind: 'reject',
        workstream: 'budget',
        round: 1,
        message: 'Over budget',
        issues: [
          { code: 'BUDGET_SUM', severity: 'error', workstream: 'budget', message: '₹42,000 over' },
        ],
      },
      {
        agent: 'workhorse',
        kind: 'revise',
        workstream: 'budget',
        round: 2,
        message: 'Trimmed decor by ₹42,000',
      },
      {
        agent: 'devils-advocate',
        kind: 'reject',
        workstream: 'schedule',
        round: 1,
        message: 'Out of order',
      },
    ];
    const threads = extractArgumentThreads(events);
    expect(threads).toHaveLength(2);
    expect(threads[0]).toEqual({
      workstream: 'budget',
      rejectRound: 1,
      rejectReason: '₹42,000 over',
      fixKind: 'revise',
      fixRound: 2,
      fixMessage: 'Trimmed decor by ₹42,000',
    });
    expect(threads[1]?.fixMessage).toBeUndefined();
  });
});
