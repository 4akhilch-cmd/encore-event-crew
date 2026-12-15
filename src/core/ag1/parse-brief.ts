/**
 * @module core/ag1/parse-brief
 * Deterministic English + Hinglish event-brief parser.
 * Extracts eventType, guests, budget, eventDate, city, venue, and startTime
 * without any network or AI call, returning both parsed values and "heard" snippets.
 */
import { EVENT, INDIAN_CITIES } from '../../config';
import type { EventType, VenueType } from '../types';
import {
  extractDateFromBrief,
  extractTimeFromBrief,
  type ExtractedField,
} from './parse-brief-date';

/** Field keys that the brief parser can extract. */
export type ParsedBriefKey =
  'eventType' | 'eventDate' | 'budget' | 'guests' | 'city' | 'venue' | 'startTime';

/** Partial event fields extracted from a natural-language sentence. */
export interface ParsedBriefFields {
  readonly eventType?: EventType;
  readonly eventDate?: string;
  readonly budget?: number;
  readonly guests?: number;
  readonly city?: string;
  readonly venue?: VenueType;
  readonly startTime?: string;
}

/** Result of deterministic brief parsing, including raw "heard" chips per field. */
export interface BriefParseResult {
  readonly fields: ParsedBriefFields;
  readonly heard: Partial<Record<ParsedBriefKey, string>>;
}

const LAKH = 100_000;
const CRORE = 10_000_000;
const THOUSAND = 1_000;
const HUNDRED = 100;

const EVENT_TYPE_RULES: readonly (readonly [RegExp, EventType])[] = [
  [/\b(shaadi|shadi|wedding|vivah|nikah|sangeet|mehendi|reception|engagement)\b/i, 'wedding'],
  [/\b(birthday|bday|b'day|janamdin|b-day)\b/i, 'birthday'],
  [
    /\b(office\s+party|corporate|offsite|townhall|company\s+(?:party|event|dinner|annual))\b/i,
    'corporate',
  ],
  [/\b(conference(?!\s+room)|summit|symposium|seminar|conclave)\b/i, 'conference'],
  [/\b(meetup|meet-up|networking|community\s+event|tech\s+talk)\b/i, 'meetup'],
  [
    /\b(college\s+fest|fest|party|anniversary|farewell|housewarming|cocktail|celebration)\b/i,
    'party',
  ],
];

const WORD_NUMBERS: Readonly<Record<string, number>> = {
  ek: 1,
  one: 1,
  dedh: 1.5,
  do: 2,
  two: 2,
  dhai: 2.5,
  teen: 3,
  three: 3,
  char: 4,
  four: 4,
  paanch: 5,
  panch: 5,
  five: 5,
  chhe: 6,
  six: 6,
  saat: 7,
  seven: 7,
  aath: 8,
  eight: 8,
  nau: 9,
  nine: 9,
  das: 10,
  ten: 10,
};

const CITY_ALIASES: Readonly<Record<string, string>> = {
  bangalore: 'Bengaluru',
  blr: 'Bengaluru',
  bombay: 'Mumbai',
  'new delhi': 'Delhi',
  ncr: 'Delhi',
  madras: 'Chennai',
  calcutta: 'Kolkata',
  cochin: 'Kochi',
  hyd: 'Hyderabad',
};

const OUTDOOR_RE =
  /\b(garden|terrace|lawn|outdoor|outdoors|open[\s-]air|rooftop|farmhouse|courtyard|poolside|beach)\b/i;
const INDOOR_RE =
  /\b(hall|banquet|indoor|indoors|auditorium|ballroom|hotel|conference\s+room|ac\s+hall)\b/i;

function extractEventType(text: string): ExtractedField<EventType> | null {
  for (const [pattern, type] of EVENT_TYPE_RULES) {
    const match = pattern.exec(text);
    if (match) return { value: type, heard: match[0] };
  }
  return null;
}

function extractGuests(text: string): ExtractedField<number> | null {
  const numMatch =
    /\b(\d{1,5})\s*(?:log|logon|people|guests?|mehman|pax|attendees?|persons?|folks)\b/i.exec(text);
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (n >= EVENT.minGuests && n <= EVENT.maxGuests) return { value: n, heard: numMatch[0] };
  }
  const hundredMatch =
    /\b(?:around\s+|about\s+)?(\d{1,2}|ek|one|dedh|do|two|dhai|teen|three|char|four|paanch|panch|five|chhe|six|saat|seven|aath|eight|nau|nine|das|ten)\s+(?:hundred|sau)(?:\s+(?:log|logon|people|guests?|pax|mehman))?\b/i.exec(
      text,
    );
  if (hundredMatch?.[1]) {
    const base = WORD_NUMBERS[hundredMatch[1].toLowerCase()] ?? Number(hundredMatch[1]);
    const n = Math.round(base * HUNDRED);
    if (n >= EVENT.minGuests && n <= EVENT.maxGuests) return { value: n, heard: hundredMatch[0] };
  }
  return null;
}

function clampBudget(amount: number): number | null {
  const rounded = Math.round(amount);
  return rounded >= EVENT.minBudget && rounded <= EVENT.maxBudget ? rounded : null;
}

function extractBudget(text: string): ExtractedField<number> | null {
  const scaled = /\b(\d+(?:\.\d+)?)\s*(lakh|lakhs|lac|lacs|l|cr|crore|crores|k)\b/i.exec(text);
  if (scaled?.[2]) {
    const unit = scaled[2].toLowerCase();
    const mult = unit.startsWith('c') ? CRORE : unit === 'k' ? THOUSAND : LAKH;
    const val = clampBudget(Number(scaled[1]) * mult);
    if (val !== null) return { value: val, heard: scaled[0] };
  }
  const wordLakh =
    /\b(ek|one|dedh|do|two|dhai|teen|three|char|four|paanch|panch|five|chhe|six|saat|seven|aath|eight|nau|nine|das|ten)\s+(lakh|lakhs|lac|crore)\b/i.exec(
      text,
    );
  if (wordLakh?.[1] && wordLakh[2]) {
    const base = WORD_NUMBERS[wordLakh[1].toLowerCase()];
    const mult = wordLakh[2].toLowerCase().startsWith('c') ? CRORE : LAKH;
    const val = base !== undefined ? clampBudget(base * mult) : null;
    if (val !== null) return { value: val, heard: wordLakh[0] };
  }
  const rupee = /(?:₹|rs\.?|inr|budget(?:\s+is|\s+of)?)\s*([\d,]{4,11})\b/i.exec(text);
  if (rupee?.[1]) {
    const val = clampBudget(Number(rupee[1].replace(/,/g, '')));
    if (val !== null) return { value: val, heard: rupee[0] };
  }
  return null;
}

function extractCity(text: string): ExtractedField<string> | null {
  for (const city of INDIAN_CITIES) {
    const match = new RegExp(`\\b${city}\\b`, 'i').exec(text);
    if (match) return { value: city, heard: match[0] };
  }
  for (const [alias, canonical] of Object.entries(CITY_ALIASES)) {
    const match = new RegExp(`\\b${alias}\\b`, 'i').exec(text);
    if (match) return { value: canonical, heard: match[0] };
  }
  return null;
}

function extractVenue(text: string): ExtractedField<VenueType> | null {
  const outMatch = OUTDOOR_RE.exec(text);
  if (outMatch) return { value: 'outdoor', heard: outMatch[0] };
  const inMatch = INDOOR_RE.exec(text);
  if (inMatch) return { value: 'indoor', heard: inMatch[0] };
  return null;
}

/**
 * Parses an English or Hinglish event description into structured form fields.
 * @param text Free-form event brief sentence.
 * @param today Reference local ISO date (`YYYY-MM-DD`).
 * @returns Extracted fields and raw "heard" chips for each matched field.
 */
export function parseBrief(text: string, today: string): BriefParseResult {
  const clean = text.trim();
  if (!clean) return { fields: {}, heard: {} };
  const eventType = extractEventType(clean);
  const eventDate = extractDateFromBrief(clean, today);
  const budget = extractBudget(clean);
  const guests = extractGuests(clean);
  const city = extractCity(clean);
  const venue = extractVenue(clean);
  const startTime = extractTimeFromBrief(clean);
  const fields: ParsedBriefFields = {
    ...(eventType ? { eventType: eventType.value } : {}),
    ...(eventDate ? { eventDate: eventDate.value } : {}),
    ...(budget ? { budget: budget.value } : {}),
    ...(guests ? { guests: guests.value } : {}),
    ...(city ? { city: city.value } : {}),
    ...(venue ? { venue: venue.value } : {}),
    ...(startTime ? { startTime: startTime.value } : {}),
  };
  const heard: Partial<Record<ParsedBriefKey, string>> = {
    ...(eventType ? { eventType: eventType.heard } : {}),
    ...(eventDate ? { eventDate: eventDate.heard } : {}),
    ...(budget ? { budget: budget.heard } : {}),
    ...(guests ? { guests: guests.heard } : {}),
    ...(city ? { city: city.heard } : {}),
    ...(venue ? { venue: venue.heard } : {}),
    ...(startTime ? { startTime: startTime.heard } : {}),
  };
  return { fields, heard };
}
