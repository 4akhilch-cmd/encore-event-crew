import { describe, expect, it } from 'vitest';
import { EVENT } from '../../src/config';
import {
  CRITIC_GEMINI_SCHEMA,
  CriticModelOutputSchema,
  CriticRequestSchema,
  EventInputSchema,
  MASTERMIND_GEMINI_SCHEMA,
  MastermindModelOutputSchema,
  MastermindRequestSchema,
  WORKHORSE_BUDGET_GEMINI_SCHEMA,
  WORKHORSE_CHECKLIST_GEMINI_SCHEMA,
  WORKHORSE_SCHEDULE_GEMINI_SCHEMA,
  WorkhorseBudgetModelOutputSchema,
  WorkhorseChecklistModelOutputSchema,
  WorkhorseRequestSchema,
  WorkhorseScheduleModelOutputSchema,
} from '../../src/lib/schemas';

const validInput = {
  eventType: 'wedding' as const,
  eventDate: '2027-02-22',
  budget: 600_000,
  guests: 150,
  notes: 'Outdoor lawn venue',
  today: '2026-12-09',
};

describe('lib/schemas EventInputSchema', () => {
  it('accepts a valid event input with and without notes', () => {
    expect(EventInputSchema.safeParse(validInput).success).toBe(true);
    expect(
      EventInputSchema.safeParse({
        eventType: validInput.eventType,
        eventDate: validInput.eventDate,
        budget: validInput.budget,
        guests: validInput.guests,
        today: validInput.today,
      }).success,
    ).toBe(true);
  });

  it('rejects bad date format and non-existent calendar dates', () => {
    expect(EventInputSchema.safeParse({ ...validInput, eventDate: '2027/02/22' }).success).toBe(
      false,
    );
    expect(EventInputSchema.safeParse({ ...validInput, eventDate: '2027-02-30' }).success).toBe(
      false,
    );
    expect(EventInputSchema.safeParse({ ...validInput, today: 'not-a-date' }).success).toBe(false);
  });

  it('rejects past dates and dates beyond 3 years ahead', () => {
    expect(EventInputSchema.safeParse({ ...validInput, eventDate: '2026-12-08' }).success).toBe(
      false,
    );
    expect(EventInputSchema.safeParse({ ...validInput, eventDate: '2029-12-10' }).success).toBe(
      false,
    );
    expect(EventInputSchema.safeParse({ ...validInput, eventDate: '2026-12-09' }).success).toBe(
      true,
    );
    expect(EventInputSchema.safeParse({ ...validInput, eventDate: '2029-12-09' }).success).toBe(
      true,
    );
  });

  it('rejects out-of-range budget, non-integer budget, and out-of-range guests', () => {
    expect(EventInputSchema.safeParse({ ...validInput, budget: 0 }).success).toBe(false);
    expect(EventInputSchema.safeParse({ ...validInput, budget: EVENT.maxBudget + 1 }).success).toBe(
      false,
    );
    expect(EventInputSchema.safeParse({ ...validInput, budget: 1000.5 }).success).toBe(false);
    expect(EventInputSchema.safeParse({ ...validInput, guests: 0 }).success).toBe(false);
    expect(EventInputSchema.safeParse({ ...validInput, guests: 10_001 }).success).toBe(false);
  });

  it('rejects unknown fields and overly long notes', () => {
    expect(EventInputSchema.safeParse({ ...validInput, extra: true }).success).toBe(false);
    expect(
      EventInputSchema.safeParse({ ...validInput, notes: 'x'.repeat(EVENT.maxNotesChars + 1) })
        .success,
    ).toBe(false);
  });

  it('validates optional city, venue, and startTime fields', () => {
    expect(
      EventInputSchema.safeParse({
        ...validInput,
        city: 'Hyderabad',
        venue: 'outdoor',
        startTime: '18:00',
      }).success,
    ).toBe(true);
    expect(EventInputSchema.safeParse({ ...validInput, city: 'New Delhi' }).success).toBe(true);
    expect(EventInputSchema.safeParse({ ...validInput, city: 'Hyd123!' }).success).toBe(false);
    expect(
      EventInputSchema.safeParse({ ...validInput, city: 'a'.repeat(EVENT.maxCityChars + 1) })
        .success,
    ).toBe(false);
    expect(EventInputSchema.safeParse({ ...validInput, venue: 'rooftop' }).success).toBe(false);
    expect(EventInputSchema.safeParse({ ...validInput, startTime: '25:00' }).success).toBe(false);
    expect(EventInputSchema.safeParse({ ...validInput, startTime: '7pm' }).success).toBe(false);
  });
});

describe('lib/schemas request and model schemas', () => {
  it('validates Mastermind, Workhorse, and Critic request bodies', () => {
    expect(MastermindRequestSchema.safeParse({ input: validInput }).success).toBe(true);
    expect(MastermindRequestSchema.safeParse({ input: validInput, extra: 1 }).success).toBe(false);

    const task = {
      id: 'task-budget',
      workstream: 'budget' as const,
      title: 'Split budget',
      instructions: 'Allocate across categories.',
    };
    const budgetArtifact = {
      workstream: 'budget' as const,
      lines: [{ category: 'Venue', amount: 150_000, note: 'Main hall' }],
    };
    expect(
      WorkhorseRequestSchema.safeParse({
        input: validInput,
        task,
        feedback: [],
        previous: budgetArtifact,
      }).success,
    ).toBe(true);

    expect(
      CriticRequestSchema.safeParse({
        input: validInput,
        artifact: {
          workstream: 'schedule',
          items: [{ id: 'sched-1', date: '2027-01-10', title: 'Book venue', phase: 'booking' }],
        },
      }).success,
    ).toBe(true);

    expect(
      CriticRequestSchema.safeParse({
        input: validInput,
        artifact: {
          workstream: 'checklist',
          items: [{ id: 'check-1', text: 'Send invites', dueDate: '2027-01-15' }],
        },
      }).success,
    ).toBe(true);
  });

  it('validates model output schemas and exposes Gemini schema definitions', () => {
    expect(
      MastermindModelOutputSchema.safeParse({
        summary: 'Wedding plan for 150 guests.',
        tasks: [
          { workstream: 'schedule', title: 'Timeline', instructions: 'Build milestones.' },
          { workstream: 'budget', title: 'Budget', instructions: 'Split ₹6,00,000.' },
          { workstream: 'checklist', title: 'Checklist', instructions: 'List tasks.' },
        ],
      }).success,
    ).toBe(true);
    expect(MastermindModelOutputSchema.safeParse({ summary: 'Short', tasks: [] }).success).toBe(
      false,
    );

    expect(
      WorkhorseScheduleModelOutputSchema.safeParse({
        items: [{ date: '2027-01-05', title: 'Lock caterer', phase: 'booking' }],
      }).success,
    ).toBe(true);
    expect(
      WorkhorseBudgetModelOutputSchema.safeParse({
        lines: [{ category: 'Catering', amount: 210000.4, note: 'Buffet' }],
      }).success,
    ).toBe(true);
    expect(
      WorkhorseChecklistModelOutputSchema.safeParse({
        items: [{ text: 'Confirm florist', dueDate: '2027-02-01' }],
      }).success,
    ).toBe(true);
    expect(
      CriticModelOutputSchema.safeParse({
        issues: [{ message: 'No rain backup for outdoor venue.', blocking: true }],
      }).success,
    ).toBe(true);
    expect(
      CriticModelOutputSchema.safeParse({
        issues: [{ message: 'Missing blocking field.' }],
      }).success,
    ).toBe(false);
    expect(
      CriticModelOutputSchema.safeParse({
        issues: [
          { message: '1', blocking: false },
          { message: '2', blocking: false },
          { message: '3', blocking: false },
          { message: '4', blocking: false },
        ],
      }).success,
    ).toBe(false);

    expect(MASTERMIND_GEMINI_SCHEMA.required).toEqual(['summary', 'tasks']);
    expect(WORKHORSE_SCHEDULE_GEMINI_SCHEMA.required).toEqual(['items']);
    expect(WORKHORSE_BUDGET_GEMINI_SCHEMA.required).toEqual(['lines']);
    expect(WORKHORSE_CHECKLIST_GEMINI_SCHEMA.required).toEqual(['items']);
    expect(CRITIC_GEMINI_SCHEMA.required).toEqual(['issues']);
  });
});
