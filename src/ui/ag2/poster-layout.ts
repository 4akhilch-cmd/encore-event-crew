/**
 * @module ui/ag2/poster-layout
 * Pure deterministic layout maths, themes, text wrapping/fitting, and plan
 * metadata extraction for the 1080x1350 Sketchbook event poster.
 */
import { isIsoDate } from '../../core/dates';
import type { EventInput, FinalPlan } from '../../core/types';
import { formatEventType } from '../format';

/** Poster canvas dimensions (4:5 portrait, Instagram / WhatsApp friendly). */
export const POSTER_SIZE = {
  width: 1080,
  height: 1350,
} as const;

/** Theme identifier for the poster palette. */
export type PosterThemeId = 'cream' | 'midnight' | 'marigold';

/** Colour tokens for one poster theme. */
export interface PosterTheme {
  readonly id: PosterThemeId;
  readonly label: string;
  readonly bg: string;
  readonly dot: string;
  readonly card: string;
  readonly ink: string;
  readonly muted: string;
  readonly pen: string;
  readonly blue: string;
  readonly green: string;
  readonly tape: string;
  readonly highlight: string;
}

/** Default Sketchbook Cream poster theme. */
export const DEFAULT_POSTER_THEME: PosterTheme = {
  id: 'cream',
  label: 'Sketchbook Cream',
  bg: '#f5f0e3',
  dot: 'rgba(40, 36, 28, 0.22)',
  card: '#faf7ef',
  ink: '#121212',
  muted: '#524f46',
  pen: '#d3261c',
  blue: '#1b3ab5',
  green: '#146c38',
  tape: 'rgba(236, 222, 170, 0.88)',
  highlight: 'rgba(255, 225, 74, 0.65)',
};

/** Three Sketchbook colour themes available in the Poster tab. */
export const POSTER_THEMES: readonly PosterTheme[] = [
  DEFAULT_POSTER_THEME,
  {
    id: 'midnight',
    label: 'Midnight Notebook',
    bg: '#101522',
    dot: 'rgba(200, 214, 245, 0.16)',
    card: '#161e31',
    ink: '#eef1f7',
    muted: '#9aa6c0',
    pen: '#ff6b63',
    blue: '#8ab4ff',
    green: '#6ee7a0',
    tape: 'rgba(232, 206, 128, 0.34)',
    highlight: 'rgba(255, 225, 74, 0.22)',
  },
  {
    id: 'marigold',
    label: 'Marigold Haldi',
    bg: '#fff4d6',
    dot: 'rgba(130, 74, 18, 0.2)',
    card: '#fffaf0',
    ink: '#2a1608',
    muted: '#6b472a',
    pen: '#c92a1d',
    blue: '#1b3ab5',
    green: '#146c38',
    tape: 'rgba(252, 198, 92, 0.72)',
    highlight: 'rgba(255, 200, 62, 0.52)',
  },
];

const WEEKDAYS: readonly string[] = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const MONTHS: readonly string[] = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MAX_HIGHLIGHTS = 3;
const MAX_TITLE_NOTES_CHARS = 44;

/** Options for fitting a wrapped text block into a bounded box. */
export interface FitTextOptions {
  readonly text: string;
  readonly maxWidth: number;
  readonly maxLines: number;
  readonly maxFontSize: number;
  readonly minFontSize: number;
  readonly step?: number;
  readonly measure: (candidate: string, fontSize: number) => number;
}

/** Result of fitting a wrapped text block. */
export interface FitTextResult {
  readonly fontSize: number;
  readonly lines: readonly string[];
}

function truncateLine(line: string, maxWidth: number, measureWidth: (s: string) => number): string {
  if (measureWidth(line) <= maxWidth) return line;
  let out = line;
  while (out.length > 1 && measureWidth(`${out}…`) > maxWidth) {
    out = out.slice(0, -1).trimEnd();
  }
  return `${out}…`;
}

/**
 * Wraps `text` into at most `maxLines` lines that fit within `maxWidth`.
 * @param text Input string to wrap.
 * @param maxWidth Maximum line width in pixels.
 * @param measureWidth Function measuring pixel width of a string.
 * @param maxLines Maximum number of lines to return.
 * @returns Array of wrapped lines (with trailing ellipsis if truncated).
 */
export function wrapTextLines(
  text: string,
  maxWidth: number,
  measureWidth: (candidate: string) => number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0 || maxLines <= 0) return [];
  const lines: string[] = [];
  let current = '';
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i] ?? '';
    const candidate = current ? `${current} ${word}` : word;
    if (measureWidth(candidate) <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        lines.push(truncateLine(rest, maxWidth, measureWidth));
        return lines;
      }
      current = word;
    }
  }
  if (current) lines.push(truncateLine(current, maxWidth, measureWidth));
  return lines.slice(0, maxLines);
}

/**
 * Finds the largest font size between `minFontSize` and `maxFontSize` where
 * `text` wraps cleanly into `maxLines` without truncation.
 * @param options Wrapping bounds and measurement callback.
 * @returns Fitted font size and wrapped lines.
 */
export function fitTextBlock(options: FitTextOptions): FitTextResult {
  const step = options.step ?? 4;
  for (let size = options.maxFontSize; size >= options.minFontSize; size -= step) {
    const measureAtSize = (s: string): number => options.measure(s, size);
    const lines = wrapTextLines(options.text, options.maxWidth, measureAtSize, options.maxLines);
    const last = lines[lines.length - 1] ?? '';
    const fitsAll = lines.length <= options.maxLines && !last.endsWith('…');
    if (fitsAll) return { fontSize: size, lines };
  }
  const minMeasure = (s: string): number => options.measure(s, options.minFontSize);
  return {
    fontSize: options.minFontSize,
    lines: wrapTextLines(options.text, options.maxWidth, minMeasure, options.maxLines),
  };
}

/** Derives a crisp poster headline from event type and optional notes. */
export function derivePosterTitle(plan: FinalPlan): string {
  const base = formatEventType(plan.input.eventType);
  const notes = plan.input.notes?.trim() ?? '';
  if (!notes) return `${base} Plan`;
  const firstClause = notes.split(/[.,;\n]/)[0]?.trim() ?? '';
  if (!firstClause) return `${base} Plan`;
  if (firstClause.length <= MAX_TITLE_NOTES_CHARS) return `${base}: ${firstClause}`;
  return `${base}: ${firstClause.slice(0, MAX_TITLE_NOTES_CHARS - 1).trimEnd()}…`;
}

/** Formats an ISO date with weekday (e.g. `Monday, 22 Feb 2027`). */
export function formatPosterDate(iso: string): string {
  if (!isIsoDate(iso)) return iso;
  const parts = iso.split('-').map(Number);
  const year = parts[0] ?? 2026;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = WEEKDAYS[date.getUTCDay()] ?? '';
  const monthName = MONTHS[date.getUTCMonth()] ?? '';
  return `${weekday}, ${String(day)} ${monthName} ${String(year)}`;
}

/** Picks up to three key schedule highlights for the poster body. */
export function pickPosterHighlights(plan: FinalPlan): readonly string[] {
  return plan.schedule.slice(0, MAX_HIGHLIGHTS).map((item) => item.title);
}

/** Reads optional city and startTime fields safely if present on EventInput. */
export function readOptionalEventMeta(input: EventInput): {
  readonly city: string;
  readonly startTime: string;
} {
  const extra = input as EventInput & { readonly city?: string; readonly startTime?: string };
  return {
    city: extra.city?.trim() ? extra.city.trim() : 'Hyderabad',
    startTime: extra.startTime?.trim() ? extra.startTime.trim() : '18:00',
  };
}
