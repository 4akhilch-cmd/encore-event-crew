/**
 * @module core/ag1/parse-brief-date
 * Pure English & Hinglish date and 24-hour time extractors for the brief parser.
 */
import { EVENT } from '../../config';
import { addDays, isIsoDate } from '../dates';

/** Matched field value paired with the raw snippet that triggered it. */
export interface ExtractedField<T> {
  readonly value: T;
  readonly heard: string;
}

const MONTHS: Readonly<Record<string, number>> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const WEEKDAYS: Readonly<Record<string, number>> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  shukravaar: 5,
  sat: 6,
  saturday: 6,
  shanivaar: 6,
  shanivar: 6,
  sun: 0,
  ravivaar: 0,
  itvaar: 0,
  somvaar: 1,
  mangalvaar: 2,
  budhvaar: 3,
  guruvaar: 4,
};

const DAYS_PER_WEEK = 7;
const DAYS_PER_MONTH = 30;
const HOURS_HALF_DAY = 12;
const MAX_HOUR = 23;
const MAX_MINUTE = 59;
const EVENING_PIVOT = 12;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function buildIso(year: number, month: number, day: number): string | null {
  const iso = `${String(year)}-${pad2(month)}-${pad2(day)}`;
  return isIsoDate(iso) ? iso : null;
}

function resolveMonthDay(
  day: number,
  month: number,
  explicitYear: number | undefined,
  today: string,
): string | null {
  const todayYear = Number(today.slice(0, 4));
  if (explicitYear !== undefined) {
    return buildIso(explicitYear, month, day);
  }
  const sameYear = buildIso(todayYear, month, day);
  if (sameYear && sameYear >= today) return sameYear;
  return buildIso(todayYear + 1, month, day);
}

function withinAllowedRange(iso: string, today: string): boolean {
  const maxYear = Number(today.slice(0, 4)) + EVENT.maxYearsAhead;
  const maxIso = `${String(maxYear)}${today.slice(4)}`;
  return iso >= today && iso <= maxIso;
}

function parseNumericDate(text: string, today: string): ExtractedField<string> | null {
  const isoMatch = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(text);
  if (isoMatch) {
    const iso = isoMatch[0];
    if (isIsoDate(iso) && withinAllowedRange(iso, today)) {
      return { value: iso, heard: iso };
    }
  }
  const dmyMatch = /\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/.exec(text);
  if (dmyMatch) {
    const iso = buildIso(Number(dmyMatch[3]), Number(dmyMatch[2]), Number(dmyMatch[1]));
    if (iso && withinAllowedRange(iso, today)) {
      return { value: iso, heard: dmyMatch[0] };
    }
  }
  return null;
}

const MONTH_NAMES =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const DAY_FIRST_RE = new RegExp(
  `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_NAMES})(?:,?\\s+(20\\d{2}))?\\b`,
  'i',
);
const MONTH_FIRST_RE = new RegExp(
  `\\b(${MONTH_NAMES})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d{2}))?\\b`,
  'i',
);

function parseNamedMonthDate(text: string, today: string): ExtractedField<string> | null {
  const dayFirst = DAY_FIRST_RE.exec(text);
  if (dayFirst?.[2]) {
    const month = MONTHS[dayFirst[2].toLowerCase()];
    if (month) {
      const year = dayFirst[3] ? Number(dayFirst[3]) : undefined;
      const iso = resolveMonthDay(Number(dayFirst[1]), month, year, today);
      if (iso && withinAllowedRange(iso, today)) return { value: iso, heard: dayFirst[0] };
    }
  }
  const monthFirst = MONTH_FIRST_RE.exec(text);
  if (monthFirst?.[1]) {
    const month = MONTHS[monthFirst[1].toLowerCase()];
    if (month) {
      const year = monthFirst[3] ? Number(monthFirst[3]) : undefined;
      const iso = resolveMonthDay(Number(monthFirst[2]), month, year, today);
      if (iso && withinAllowedRange(iso, today)) return { value: iso, heard: monthFirst[0] };
    }
  }
  return null;
}

function parseTareekhDate(text: string, today: string): ExtractedField<string> | null {
  const tareekh = /\b(\d{1,2})\s*(?:tareekh|tarikh)\b/i.exec(text);
  if (!tareekh?.[1]) return null;
  const day = Number(tareekh[1]);
  const todayMonth = Number(today.slice(5, 7));
  const todayDay = Number(today.slice(8, 10));
  const targetMonth = day >= todayDay ? todayMonth : (todayMonth % 12) + 1;
  const year = targetMonth < todayMonth ? Number(today.slice(0, 4)) + 1 : Number(today.slice(0, 4));
  const iso = buildIso(year, targetMonth, day);
  return iso && withinAllowedRange(iso, today) ? { value: iso, heard: tareekh[0] } : null;
}

function parseRelativeDate(text: string, today: string): ExtractedField<string> | null {
  const relMatch = /\bin\s+(\d{1,2})\s+(day|days|week|weeks|month|months)\b/i.exec(text);
  if (relMatch?.[2]) {
    const count = Number(relMatch[1]);
    const unit = relMatch[2].toLowerCase();
    const mult = unit.startsWith('month')
      ? DAYS_PER_MONTH
      : unit.startsWith('week')
        ? DAYS_PER_WEEK
        : 1;
    const iso = addDays(today, count * mult);
    if (withinAllowedRange(iso, today)) return { value: iso, heard: relMatch[0] };
  }
  const wkMatch =
    /\b(next|this|agle|is|on)\s+(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?|ravivaar|itvaar|somvaar|mangalvaar|budhvaar|guruvaar|shukravaar|shanivaar|shanivar)\b/i.exec(
      text,
    );
  if (wkMatch?.[2]) {
    const targetDay = WEEKDAYS[wkMatch[2].toLowerCase()];
    if (targetDay !== undefined) {
      const [y, m, d] = today.split('-').map(Number);
      const currentDow = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1)).getUTCDay();
      let delta = (targetDay - currentDow + DAYS_PER_WEEK) % DAYS_PER_WEEK;
      const prefix = wkMatch[1]?.toLowerCase();
      if (delta === 0 || prefix === 'next' || prefix === 'agle') delta += DAYS_PER_WEEK;
      return { value: addDays(today, delta), heard: wkMatch[0] };
    }
  }
  return parseTareekhDate(text, today);
}

/**
 * Extracts a valid event date (`YYYY-MM-DD`) from English or Hinglish text.
 * @param text Raw user brief text.
 * @param today Reference local ISO date (`YYYY-MM-DD`).
 * @returns Matched ISO date and heard snippet, or `null`.
 */
export function extractDateFromBrief(text: string, today: string): ExtractedField<string> | null {
  return (
    parseNumericDate(text, today) ??
    parseNamedMonthDate(text, today) ??
    parseRelativeDate(text, today)
  );
}

function to24Hour(hour: number, minute: number, meridiem: 'am' | 'pm'): string | null {
  if (hour < 1 || hour > HOURS_HALF_DAY || minute < 0 || minute > MAX_MINUTE) return null;
  let h24 = hour % HOURS_HALF_DAY;
  if (meridiem === 'pm') h24 += HOURS_HALF_DAY;
  return `${pad2(h24)}:${pad2(minute)}`;
}

/**
 * Extracts a 24-hour `HH:MM` start time from English or Hinglish text.
 * @param text Raw user brief text.
 * @returns Matched `HH:MM` string and heard snippet, or `null`.
 */
export function extractTimeFromBrief(text: string): ExtractedField<string> | null {
  const ampm = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(text);
  if (ampm?.[3]) {
    const t = to24Hour(
      Number(ampm[1]),
      Number(ampm[2] ?? '0'),
      ampm[3].toLowerCase() as 'am' | 'pm',
    );
    if (t) return { value: t, heard: ampm[0] };
  }
  const hinglish =
    /\b(subah|morning|dopahar|afternoon|shaam|sham|evening|raat|night)\s+(?:ko\s+)?(\d{1,2})(?::(\d{2}))?(?:\s*baje)?\b/i.exec(
      text,
    );
  if (hinglish?.[1]) {
    const word = hinglish[1].toLowerCase();
    const hour = Number(hinglish[2]);
    const minute = Number(hinglish[3] ?? '0');
    const isPm =
      word !== 'subah' && word !== 'morning' && (word !== 'dopahar' || hour < EVENING_PIVOT);
    const t = to24Hour(hour, minute, isPm ? 'pm' : 'am');
    if (t) return { value: t, heard: hinglish[0] };
  }
  const baje = /\b(\d{1,2})(?::(\d{2}))?\s*baje\b/i.exec(text);
  if (baje) {
    const h = Number(baje[1]);
    const t = to24Hour(h, Number(baje[2] ?? '0'), h >= 1 && h <= 11 ? 'pm' : 'am');
    if (t) return { value: t, heard: baje[0] };
  }
  const h24 = /\b([01]\d|2[0-3]):([0-5]\d)\b/.exec(text);
  if (h24?.[1] && h24[2] && Number(h24[1]) <= MAX_HOUR) {
    return { value: `${h24[1]}:${h24[2]}`, heard: h24[0] };
  }
  return null;
}
