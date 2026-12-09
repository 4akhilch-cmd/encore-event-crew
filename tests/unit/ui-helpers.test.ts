import { describe, expect, it } from 'vitest';
import type { EventInput, FinalPlan } from '../../src/core/types';
import { buildIcs, buildPlanText } from '../../src/ui/export';
import { validateEventForm } from '../../src/ui/form';
import {
  addDaysIso,
  addYearsIso,
  daysBetweenIso,
  formatEventType,
  formatIsoDate,
  formatRupees,
  hashEventInput,
  parseIsoDateUtc,
  toLocalIsoDate,
} from '../../src/ui/format';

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
  mastermind: {
    summary: 'Three parallel workstreams.',
    tasks: [],
  },
  schedule: [
    { id: 's1', date: '2026-12-15', title: 'Book venue, catering; lock menu', phase: 'planning' },
    { id: 's2', date: '2027-02-22', title: 'Wedding day', phase: 'event-day' },
  ],
  budget: [
    { category: 'Venue', amount: 150_000, note: 'Lawn + hall' },
    { category: 'Catering', amount: 210_000, note: '150 guests' },
    { category: 'Decor', amount: 240_000, note: 'Lighting and stage' },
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

  it('performs UTC-safe date arithmetic and rejects invalid calendar dates', () => {
    expect(parseIsoDateUtc('2026-02-30')).toBeNull();
    expect(addDaysIso('2026-12-09', 75)).toBe('2027-02-22');
    expect(addYearsIso('2026-12-09', 3)).toBe('2029-12-09');
    expect(daysBetweenIso('2026-12-09', '2027-02-22')).toBe(75);
    expect(daysBetweenIso('bad', '2027-02-22')).toBe(0);
    expect(toLocalIsoDate(new Date(2026, 11, 9))).toBe('2026-12-09');
  });

  it('produces stable deterministic hashes for event inputs', () => {
    const a = hashEventInput(SAMPLE_INPUT);
    const b = hashEventInput({ ...SAMPLE_INPUT });
    const c = hashEventInput({ ...SAMPLE_INPUT, guests: 151 });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});

describe('ui/export', () => {
  it('builds a valid RFC 5545 .ics calendar with escaped all-day VEVENTs', () => {
    const ics = buildIcs(SAMPLE_PLAN);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('VERSION:2.0\r\n');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261215\r\n');
    expect(ics).toContain('DTEND;VALUE=DATE:20261216\r\n');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270222\r\n');
    expect(ics).toContain('DTEND;VALUE=DATE:20270223\r\n');
    expect(ics).toContain('SUMMARY:Book venue\\, catering\\; lock menu\r\n');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('builds a clean plain-text export with schedule, budget total, and checklist', () => {
    const text = buildPlanText(SAMPLE_PLAN);
    expect(text).toContain('ENCORE EVENT PLAN — WEDDING');
    expect(text).toContain('Guests: 150 | Budget: ₹6,00,000');
    expect(text).toContain('SCHEDULE');
    expect(text).toContain('Book venue, catering; lock menu');
    expect(text).toContain('BUDGET SPLIT');
    expect(text).toContain('Total: ₹6,00,000');
    expect(text).toContain('CHECKLIST');
    expect(text).toContain('[ ] Confirm guest list');
  });
});

describe('ui/form validation', () => {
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
    expect(res.input).toEqual({
      eventType: 'wedding',
      eventDate: '2027-02-22',
      budget: 600_000,
      guests: 150,
      today: '2026-12-09',
      notes: 'Evening outdoor reception',
    });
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
});
