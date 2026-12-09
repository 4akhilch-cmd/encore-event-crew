import { describe, expect, it } from 'vitest';
import type { Artifact, EventInput, Issue, MastermindTask } from '../../src/core/types';
import {
  buildCriticPrompt,
  buildMastermindPrompt,
  buildUserPrompt,
  buildWorkhorsePrompt,
  DEVILS_ADVOCATE_PROMPT,
  MASTERMIND_PROMPT,
  SYSTEM_INSTRUCTION,
  WORKHORSE_PROMPT,
} from '../../src/lib/prompts';

const baseInput: EventInput = {
  eventType: 'wedding',
  eventDate: '2027-02-22',
  budget: 600_000,
  guests: 150,
  notes: '<b>Outdoor</b> garden venue',
  today: '2026-12-09',
};

describe('lib/prompts', () => {
  it('includes untrusted-input and no-HTML rules in all role system instructions', () => {
    for (const prompt of [MASTERMIND_PROMPT, WORKHORSE_PROMPT, DEVILS_ADVOCATE_PROMPT]) {
      expect(prompt).toContain(SYSTEM_INSTRUCTION);
      expect(prompt).toContain('<user_input>');
    }
    expect(MASTERMIND_PROMPT).toContain('Mastermind');
    expect(WORKHORSE_PROMPT).toContain('Workhorse');
    expect(DEVILS_ADVOCATE_PROMPT).toContain("Devil's Advocate");
    expect(DEVILS_ADVOCATE_PROMPT).toContain('Never praise');
  });

  it('keeps buildUserPrompt wrapping user text', () => {
    const out = buildUserPrompt('Summarise.', '<script>x</script>hello');
    expect(out).toContain('<user_input>x hello</user_input>');
  });

  it('computes days until event and budget per guest in Mastermind prompt and wraps notes', () => {
    const prompt = buildMastermindPrompt(baseInput);
    expect(prompt).toContain('wedding');
    expect(prompt).toContain('75 days from today');
    expect(prompt).toContain('₹4000 per guest');
    expect(prompt).toContain('<user_input>Outdoor garden venue</user_input>');
    expect(prompt).not.toContain('<b>');

    const noNotesInput: EventInput = {
      eventType: 'meetup',
      eventDate: '2026-12-19',
      budget: 20_000,
      guests: 40,
      today: '2026-12-09',
    };
    const noNotesPrompt = buildMastermindPrompt(noNotesInput);
    expect(noNotesPrompt).toContain('10 days from today');
    expect(noNotesPrompt).toContain('₹500 per guest');
    expect(noNotesPrompt).not.toContain('<user_input>');
  });

  it('builds Workhorse prompts for all three workstreams and includes revision feedback + previous draft', () => {
    const schedTask: MastermindTask = {
      id: 'task-schedule',
      workstream: 'schedule',
      title: 'Build timeline',
      instructions: 'Cover booking and event day.',
    };
    expect(buildWorkhorsePrompt(baseInput, schedTask, [])).toContain('6 to 8');
    const shortInput: EventInput = { ...baseInput, eventDate: '2026-12-18' };
    expect(buildWorkhorsePrompt(shortInput, schedTask, [])).toContain('6 to 7');

    const checkTask: MastermindTask = {
      id: 'task-checklist',
      workstream: 'checklist',
      title: 'Build checklist',
      instructions: 'List tasks with due dates.',
    };
    expect(buildWorkhorsePrompt(baseInput, checkTask, [])).toContain('dueDate');

    const budgetTask: MastermindTask = {
      id: 'task-budget',
      workstream: 'budget',
      title: 'Split budget',
      instructions: 'Match exact total.',
    };
    const feedback: Issue[] = [
      {
        code: 'BUDGET_SUM',
        severity: 'error',
        message: 'Adds up to ₹6,42,000 — ₹42,000 over.',
        workstream: 'budget',
      },
    ];
    const previous: Artifact = {
      workstream: 'budget',
      lines: [{ category: 'Venue', amount: 642_000, note: 'All in' }],
    };
    const revised = buildWorkhorsePrompt(baseInput, budgetTask, feedback, previous);
    expect(revised).toContain('600000');
    expect(revised).toContain('₹120000');
    expect(revised).toContain('₹30000');
    expect(revised).toContain('[ERROR BUDGET_SUM]');
    expect(revised).toContain('Adds up to ₹6,42,000 — ₹42,000 over.');
    expect(revised).toContain('Previous draft to revise');
    expect(revised).toContain('"amount":642000');
  });

  it('builds Critic prompt with event facts and draft artifact', () => {
    const artifact: Artifact = {
      workstream: 'schedule',
      items: [{ id: 'sched-1', date: '2027-01-10', title: 'Book hall', phase: 'booking' }],
    };
    const prompt = buildCriticPrompt(baseInput, artifact);
    expect(prompt).toContain('schedule');
    expect(prompt).toContain('Book hall');
    expect(prompt).toContain('Never praise');
  });
});
