/**
 * @module core/ag1/date-check
 * Pure Indian event-date checker: finds ±3 day holiday/festival clashes,
 * city-aware monsoon, exam-season and wedding-season demand pressure,
 * weekday vs weekend notes, and 3 better nearby dates within ±21 days.
 */
import { addDays, daysBetween } from '../dates';
import type { EventInput } from '../types';
import {
  CITY_MONSOON_MONTHS,
  DEFAULT_MONSOON_MONTHS,
  EXAM_MONTHS,
  INDIAN_HOLIDAYS_2026_2027,
  PEAK_WEDDING_MONTHS,
  type IndianHoliday,
} from './calendar-data';

/** One holiday or festival clash within ±3 days of the event date. */
export interface DateClash {
  readonly holiday: IndianHoliday;
  readonly offsetDays: number;
}

/** One recommended nearby alternative date. */
export interface BetterDateOption {
  readonly date: string;
  readonly weekday: string;
  readonly score: number;
  readonly reason: string;
}

/** Complete Date Check analysis for an event date. */
export interface DateCheckReport {
  readonly eventDate: string;
  readonly city: string;
  readonly weekdayName: string;
  readonly isWeekend: boolean;
  readonly weekdayNote: string;
  readonly clashes: readonly DateClash[];
  readonly demandLevel: 'high' | 'moderate' | 'low';
  readonly demandNote: string;
  readonly seasonalNotes: readonly string[];
  readonly betterDates: readonly BetterDateOption[];
}

const CLASH_WINDOW_DAYS = 3;
const SCAN_WINDOW_DAYS = 21;
const TOP_ALTERNATIVES = 3;
const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

function getUtcDow(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1)).getUTCDay();
}

function getMonth(iso: string): number {
  return Number(iso.slice(5, 7));
}

/**
 * Finds all Indian holidays/festivals within ±3 days of `iso`.
 * @param iso Candidate ISO date (`YYYY-MM-DD`).
 * @returns Ordered list of nearby holiday clashes.
 */
export function findHolidayClashes(iso: string): readonly DateClash[] {
  const clashes: DateClash[] = [];
  for (const holiday of INDIAN_HOLIDAYS_2026_2027) {
    const diff = daysBetween(iso, holiday.date);
    if (Math.abs(diff) <= CLASH_WINDOW_DAYS) {
      clashes.push({ holiday, offsetDays: diff });
    }
  }
  return clashes.sort((a, b) => Math.abs(a.offsetDays) - Math.abs(b.offsetDays));
}

function isLongWeekend(iso: string, clashes: readonly DateClash[]): boolean {
  const dow = getUtcDow(iso);
  if (dow !== 0 && dow !== 5 && dow !== 6) return false;
  return clashes.some((c) => {
    const hDow = getUtcDow(c.holiday.date);
    return Math.abs(c.offsetDays) <= 2 && (hDow === 1 || hDow === 5);
  });
}

function buildSeasonalNotes(
  iso: string,
  city: string,
  venue: EventInput['venue'],
): readonly string[] {
  const month = getMonth(iso);
  const notes: string[] = [];
  const cityKey = city.trim().toLowerCase();
  const monsoonMonths = CITY_MONSOON_MONTHS[cityKey] ?? DEFAULT_MONSOON_MONTHS;
  if (monsoonMonths.includes(month)) {
    const cityLabel = city.trim() || 'most of India';
    const extra =
      venue === 'outdoor' ? ' (outdoor venue — book waterproof canopy or indoor backup)' : '';
    notes.push(`Monsoon season in ${cityLabel}${extra}.`);
  }
  if (EXAM_MONTHS.boardExams.includes(month)) {
    notes.push(
      'Board exam window (Feb–Apr): families with school students may have tight schedules.',
    );
  }
  if (EXAM_MONTHS.semesterExams.includes(month)) {
    notes.push(
      'University semester exam window (Apr–May / Nov–Dec): student/younger guest attendance can dip.',
    );
  }
  if (PEAK_WEDDING_MONTHS.includes(month)) {
    notes.push(
      'Peak wedding season: venues, caterers, and photographers book out 3–6 months early.',
    );
  }
  return notes;
}

function scoreCandidateDate(
  iso: string,
  city: string,
): {
  readonly score: number;
  readonly clashes: readonly DateClash[];
  readonly isWeekend: boolean;
} {
  const dow = getUtcDow(iso);
  const isWeekend = dow === 0 || dow === 6;
  const isFriday = dow === 5;
  const clashes = findHolidayClashes(iso);
  let score = 50;
  if (isWeekend) score += 25;
  else if (isFriday) score += 15;
  for (const c of clashes) {
    score -= c.offsetDays === 0 ? 45 : Math.abs(c.offsetDays) === 1 ? 25 : 12;
  }
  const monsoonMonths = CITY_MONSOON_MONTHS[city.trim().toLowerCase()] ?? DEFAULT_MONSOON_MONTHS;
  if (monsoonMonths.includes(getMonth(iso))) score -= 10;
  return { score, clashes, isWeekend };
}

function findBetterDates(
  eventDate: string,
  today: string,
  city: string,
): readonly BetterDateOption[] {
  const candidates: BetterDateOption[] = [];
  for (let delta = -SCAN_WINDOW_DAYS; delta <= SCAN_WINDOW_DAYS; delta += 1) {
    if (delta === 0) continue;
    const date = addDays(eventDate, delta);
    if (date < today) continue;
    const { score, clashes, isWeekend } = scoreCandidateDate(date, city);
    const weekday = WEEKDAY_NAMES[getUtcDow(date)] ?? 'Day';
    const reason =
      clashes.length === 0
        ? isWeekend
          ? 'Clean weekend with zero festival clashes'
          : 'Clash-free weekday (lower venue rates)'
        : `${String(clashes.length)} minor nearby festival (${clashes[0]?.holiday.name ?? ''})`;
    candidates.push({ date, weekday, score, reason });
  }
  return candidates
    .sort(
      (a, b) =>
        b.score - a.score ||
        Math.abs(daysBetween(eventDate, a.date)) - Math.abs(daysBetween(eventDate, b.date)),
    )
    .slice(0, TOP_ALTERNATIVES);
}

/**
 * Evaluates an event date against the 2026–2027 Indian holiday, exam, monsoon,
 * and peak-season tables and recommends 3 better nearby dates.
 * @param input Event planning parameters.
 * @param cityOverride Optional city name when `input.city` is blank.
 * @returns Complete {@link DateCheckReport}.
 */
export function evaluateDateCheck(input: EventInput, cityOverride?: string): DateCheckReport {
  const city = (cityOverride ?? input.city ?? 'Hyderabad').trim() || 'Hyderabad';
  const dow = getUtcDow(input.eventDate);
  const weekdayName = WEEKDAY_NAMES[dow] ?? 'Day';
  const isWeekend = dow === 0 || dow === 6;
  const clashes = findHolidayClashes(input.eventDate);
  const longWknd = isLongWeekend(input.eventDate, clashes);
  const peakWedding = PEAK_WEDDING_MONTHS.includes(getMonth(input.eventDate));

  const demandReasons: string[] = [];
  if (clashes.length > 0) demandReasons.push('festival week');
  if (longWknd) demandReasons.push('long weekend travel surge');
  if (peakWedding) demandReasons.push('peak wedding season');
  const demandLevel: 'high' | 'moderate' | 'low' =
    demandReasons.length >= 2 || clashes.some((c) => c.offsetDays === 0)
      ? 'high'
      : demandReasons.length === 1 || isWeekend
        ? 'moderate'
        : 'low';
  const demandNote =
    demandReasons.length > 0
      ? `High/elevated pricing pressure (${demandReasons.join(', ')}). Lock vendors early.`
      : isWeekend
        ? 'Standard weekend demand — book key vendors at least 6–8 weeks ahead.'
        : 'Lower weekday demand — strong room to negotiate venue and decor rates.';

  return {
    eventDate: input.eventDate,
    city,
    weekdayName,
    isWeekend,
    weekdayNote: isWeekend
      ? `${weekdayName} (weekend) — highest guest attendance, premium venue pricing.`
      : `${weekdayName} (weekday) — lower venue rates, confirm outstation guest travel.`,
    clashes,
    demandLevel,
    demandNote,
    seasonalNotes: buildSeasonalNotes(input.eventDate, city, input.venue),
    betterDates: findBetterDates(input.eventDate, input.today, city),
  };
}
