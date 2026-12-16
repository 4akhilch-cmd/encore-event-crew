import { describe, expect, it } from 'vitest';
import { describeRevision } from '../../src/core/revision-diff';
import type { Artifact } from '../../src/core/types';

const budget = (lines: [string, number][]): Artifact => ({
  workstream: 'budget',
  lines: lines.map(([category, amount]) => ({ category, amount, note: '' })),
});
const schedule = (items: [string, string][]): Artifact => ({
  workstream: 'schedule',
  items: items.map(([title, date], i) => ({ id: `s${String(i)}`, title, date, phase: 'booking' })),
});
const checklist = (items: [string, string][]): Artifact => ({
  workstream: 'checklist',
  items: items.map(([text, dueDate], i) => ({ id: `c${String(i)}`, text, dueDate })),
});

describe('describeRevision', () => {
  it('names changed, added and dropped budget lines with the new total', () => {
    const before = budget([
      ['Catering', 300000],
      ['Decor', 120000],
      ['Gifts', 40000],
    ]);
    const after = budget([
      ['Catering', 300000],
      ['Decor', 60000],
      ['Contingency', 30000],
    ]);
    expect(describeRevision(before, after)).toBe(
      'Total ₹4,60,000 → ₹3,90,000: Decor ₹1,20,000 → ₹60,000; added Contingency ₹30,000; dropped Gifts.',
    );
  });

  it('says the total stayed when only the split moved, and handles no line changes', () => {
    const before = budget([
      ['Catering', 100],
      ['Decor', 50],
    ]);
    expect(
      describeRevision(
        before,
        budget([
          ['Catering', 50],
          ['Decor', 100],
        ]),
      ),
    ).toBe('Total stays ₹150: Catering ₹100 → ₹50; Decor ₹50 → ₹100.');
    expect(describeRevision(before, before)).toBe('Total stays ₹150.');
  });

  it('lists moved and added schedule milestones', () => {
    const before = schedule([
      ['Book venue', '2027-02-20'],
      ['Send invites', '2027-01-10'],
    ]);
    const after = schedule([
      ['Book venue', '2026-12-20'],
      ['Send invites', '2027-01-10'],
      ['Sound check', '2027-02-28'],
    ]);
    expect(describeRevision(before, after)).toBe(
      'Moved "Book venue" to 20 Dec; added 1 milestone (now 3).',
    );
  });

  it('counts added and dropped checklist tasks, or reports rewording', () => {
    const before = checklist([
      ['A', '2027-01-01'],
      ['B', '2027-01-02'],
    ]);
    const after = checklist([
      ['A', '2027-01-01'],
      ['C', '2027-01-03'],
      ['D', '2027-01-04'],
    ]);
    expect(describeRevision(before, after)).toBe('Added 2 tasks; dropped 1 (now 3).');
    expect(describeRevision(before, before)).toBe('Reworded items (now 2).');
  });

  it('returns null for mismatched workstreams', () => {
    expect(describeRevision(budget([]), checklist([]))).toBeNull();
  });
});
