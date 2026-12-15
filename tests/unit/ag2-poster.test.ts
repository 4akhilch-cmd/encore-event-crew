import { describe, expect, it } from 'vitest';
import type { FinalPlan } from '../../src/core/types';
import {
  derivePosterTitle,
  fitTextBlock,
  formatPosterDate,
  pickPosterHighlights,
  POSTER_SIZE,
  POSTER_THEMES,
  readOptionalEventMeta,
  wrapTextLines,
} from '../../src/ui/ag2/poster-layout';

const SAMPLE_PLAN: FinalPlan = {
  input: {
    eventType: 'wedding',
    eventDate: '2027-02-22',
    budget: 600_000,
    guests: 150,
    today: '2026-12-09',
    notes: 'Evening outdoor reception with acoustic band. Rain canopy backup.',
  },
  mastermind: { summary: 'Three workstreams.', tasks: [] },
  schedule: [
    { id: 's1', date: '2026-12-15', title: 'Book garden venue', phase: 'planning' },
    { id: 's2', date: '2027-01-10', title: 'Lock vegetarian caterer', phase: 'booking' },
    { id: 's3', date: '2027-02-15', title: 'Confirm rain canopy', phase: 'final-week' },
    { id: 's4', date: '2027-02-22', title: 'Wedding evening', phase: 'event-day' },
  ],
  budget: [],
  checklist: [],
  rounds: { schedule: 0, budget: 0, checklist: 0 },
  repaired: [],
  events: [],
  source: 'ai',
};

describe('ui/ag2/poster-layout', () => {
  it('defines 1080x1350 dimensions and 3 distinct colour themes', () => {
    expect(POSTER_SIZE).toEqual({ width: 1080, height: 1350 });
    expect(POSTER_THEMES).toHaveLength(3);
    expect(new Set(POSTER_THEMES.map((t) => t.id)).size).toBe(3);
  });

  it('wraps text cleanly within maxWidth and truncates with ellipsis when exceeding maxLines', () => {
    const monoMeasure = (s: string): number => s.length * 10;
    const lines = wrapTextLines('Plan the event and let agents argue', 150, monoMeasure, 3);
    expect(lines).toEqual(['Plan the event', 'and let agents', 'argue']);

    const clipped = wrapTextLines('One two three four five six seven eight', 100, monoMeasure, 2);
    expect(clipped).toHaveLength(2);
    expect(clipped[1]?.endsWith('…')).toBe(true);
    expect(wrapTextLines('   ', 100, monoMeasure, 2)).toEqual([]);
  });

  it('fits a text block by stepping down font size until it fits without truncation', () => {
    const result = fitTextBlock({
      text: 'Grand Evening Wedding Reception',
      maxWidth: 400,
      maxLines: 2,
      maxFontSize: 72,
      minFontSize: 24,
      step: 4,
      measure: (s, size) => s.length * (size * 0.55),
    });
    expect(result.fontSize).toBeGreaterThanOrEqual(24);
    expect(result.fontSize).toBeLessThanOrEqual(72);
    expect(result.lines.length).toBeLessThanOrEqual(2);
    expect(result.lines[result.lines.length - 1]?.endsWith('…')).toBe(false);

    const minFallback = fitTextBlock({
      text: 'Super long title that cannot possibly fit even at minimum font size',
      maxWidth: 60,
      maxLines: 2,
      maxFontSize: 32,
      minFontSize: 20,
      measure: (s, size) => s.length * size,
    });
    expect(minFallback.fontSize).toBe(20);
  });

  it('derives title, weekday date, 3 highlights, and optional city/startTime defaults', () => {
    expect(derivePosterTitle(SAMPLE_PLAN)).toBe(
      'Wedding: Evening outdoor reception with acoustic band',
    );
    expect(
      derivePosterTitle({
        ...SAMPLE_PLAN,
        input: {
          ...SAMPLE_PLAN.input,
          notes: 'Very long reception description that exceeds forty four characters easily',
        },
      }).endsWith('…'),
    ).toBe(true);
    expect(derivePosterTitle({ ...SAMPLE_PLAN, input: { ...SAMPLE_PLAN.input, notes: '' } })).toBe(
      'Wedding Plan',
    );
    expect(formatPosterDate('2027-02-22')).toBe('Monday, 22 Feb 2027');
    expect(formatPosterDate('bad')).toBe('bad');
    expect(pickPosterHighlights(SAMPLE_PLAN)).toEqual([
      'Book garden venue',
      'Lock vegetarian caterer',
      'Confirm rain canopy',
    ]);
    expect(readOptionalEventMeta(SAMPLE_PLAN.input)).toEqual({
      city: 'Hyderabad',
      startTime: '18:00',
    });
  });
});
