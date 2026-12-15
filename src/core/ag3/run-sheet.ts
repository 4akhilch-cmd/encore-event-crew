/**
 * @module core/ag3/run-sheet
 * F9 — Deterministic minute-by-minute event-day run sheet generator,
 * guest-count duration scaling, delay shifting, and live NOW/NEXT state math.
 */
import type { EventInput, EventType } from '../types';

/** Owner role responsible for executing a run-sheet cue. */
export type RunSheetOwner = 'host' | 'caterer' | 'dj' | 'volunteer';

/** One minute-by-minute item in the event-day run sheet. */
export interface RunSheetItem {
  readonly id: string;
  readonly title: string;
  readonly startMin: number;
  readonly durationMin: number;
  readonly owner: RunSheetOwner;
  readonly cue: string;
}

/** Status of a run-sheet item during live execution. */
export type RunSheetStatus = 'done' | 'active' | 'upcoming';

/** Live snapshot computed for a given minute-of-day. */
export interface LiveSnapshot {
  readonly activeIndex: number;
  readonly activeItem: RunSheetItem | null;
  readonly nextItem: RunSheetItem | null;
  readonly minutesLeft: number;
  readonly progressPct: number;
  readonly nextStartsInSec: number;
  readonly statuses: readonly RunSheetStatus[];
}

interface CueTemplate {
  readonly title: string;
  readonly durationMin: number;
  readonly owner: RunSheetOwner;
  readonly cue: string;
  readonly scalesWithGuests?: boolean;
}

const DEFAULT_START_MIN = 18 * 60;
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * 60;
const SECONDS_PER_MINUTE = 60;
const MEDIUM_CROWD = 150;
const LARGE_CROWD = 300;
const MEDIUM_SCALE_MIN = 15;
const LARGE_SCALE_MIN = 25;
const PERCENT_SCALE = 100;
const NOON_HOUR = 12;
const MAX_TITLE_NOTES = 48;

const TEMPLATES: Readonly<Record<EventType, readonly CueTemplate[]>> = {
  wedding: [
    {
      title: 'Vendor setup & load-in',
      durationMin: 60,
      owner: 'volunteer',
      cue: 'Confirm power, stage, and buffet tables.',
    },
    {
      title: 'Decor & lighting check',
      durationMin: 30,
      owner: 'host',
      cue: 'Walk floral arch, stage lights, and signage.',
    },
    {
      title: 'Baraat / Grand entry',
      durationMin: 40,
      owner: 'dj',
      cue: 'Cue dhol/entry track and clear main aisle.',
      scalesWithGuests: true,
    },
    {
      title: 'Ceremony / Varmala',
      durationMin: 60,
      owner: 'host',
      cue: 'Check cordless mics and family front row.',
    },
    {
      title: 'Dinner buffet service',
      durationMin: 75,
      owner: 'caterer',
      cue: 'Open both sides of buffet and live counters.',
      scalesWithGuests: true,
    },
    {
      title: 'Sangeet & dance floor',
      durationMin: 60,
      owner: 'dj',
      cue: 'Drop high-energy playlist after family toast.',
    },
    {
      title: 'Send-off & favours',
      durationMin: 25,
      owner: 'volunteer',
      cue: 'Hand out return gifts near main exit.',
    },
    {
      title: 'Teardown & venue handover',
      durationMin: 40,
      owner: 'volunteer',
      cue: 'Pack gifts, settle final vendor slips.',
    },
  ],
  birthday: [
    {
      title: 'Venue & balloon setup',
      durationMin: 45,
      owner: 'volunteer',
      cue: 'Set backdrop, gift table, and cake stand.',
    },
    {
      title: 'Guest welcome & starters',
      durationMin: 40,
      owner: 'caterer',
      cue: 'Circulate welcome drinks and finger food.',
      scalesWithGuests: true,
    },
    {
      title: 'Games & group photos',
      durationMin: 35,
      owner: 'host',
      cue: 'Gather family and friends near stage.',
    },
    {
      title: 'Cake cutting & toast',
      durationMin: 25,
      owner: 'dj',
      cue: 'Dim lights slightly and cue birthday song.',
    },
    {
      title: 'Dinner & dessert',
      durationMin: 60,
      owner: 'caterer',
      cue: 'Open main buffet and ice-cream counter.',
      scalesWithGuests: true,
    },
    {
      title: 'Music, return gifts & wrap',
      durationMin: 40,
      owner: 'volunteer',
      cue: 'Hand out goodie bags and pack decor.',
    },
  ],
  conference: [
    {
      title: 'Registration & badges',
      durationMin: 45,
      owner: 'volunteer',
      cue: 'Open check-in desks and QR scanners.',
      scalesWithGuests: true,
    },
    {
      title: 'Opening keynote',
      durationMin: 45,
      owner: 'host',
      cue: 'Test lapel mic and clicker 10 min prior.',
    },
    {
      title: 'Morning breakout sessions',
      durationMin: 75,
      owner: 'volunteer',
      cue: 'Keep 5-min timecards visible to speakers.',
    },
    {
      title: 'Lunch & expo booths',
      durationMin: 60,
      owner: 'caterer',
      cue: 'Keep veg/non-veg lanes clearly signed.',
      scalesWithGuests: true,
    },
    {
      title: 'Afternoon panel & Q&A',
      durationMin: 60,
      owner: 'host',
      cue: 'Pass handheld runner mics to audience.',
    },
    {
      title: 'Networking mixer & close',
      durationMin: 45,
      owner: 'dj',
      cue: 'Play ambient lounge audio and serve tea.',
    },
  ],
  corporate: [
    {
      title: 'AV check & room setup',
      durationMin: 45,
      owner: 'volunteer',
      cue: 'Test HDMI backup, podium mic, and Wi-Fi.',
    },
    {
      title: 'Arrival & coffee reception',
      durationMin: 35,
      owner: 'caterer',
      cue: 'Keep hot tea/coffee stocked at entry.',
      scalesWithGuests: true,
    },
    {
      title: 'Leadership address & awards',
      durationMin: 60,
      owner: 'host',
      cue: 'Line up trophies and stage walk-on music.',
    },
    {
      title: 'Dinner & team mixer',
      durationMin: 75,
      owner: 'caterer',
      cue: 'Open dinner counters right on cue.',
      scalesWithGuests: true,
    },
    {
      title: 'Wrap-up & cab dispatch',
      durationMin: 30,
      owner: 'volunteer',
      cue: 'Coordinate exit signage and lost-and-found.',
    },
  ],
  party: [
    {
      title: 'Sound check & bar setup',
      durationMin: 45,
      owner: 'dj',
      cue: 'Test bass levels and ambient uplights.',
    },
    {
      title: 'Guest arrival & starters',
      durationMin: 45,
      owner: 'caterer',
      cue: 'Serve mocktails and circulating platters.',
      scalesWithGuests: true,
    },
    {
      title: 'Party games & spotlight',
      durationMin: 35,
      owner: 'host',
      cue: 'Kick off group toast and photo booth.',
    },
    {
      title: 'Dinner spread',
      durationMin: 60,
      owner: 'caterer',
      cue: 'Keep mains warm and replenish trays.',
      scalesWithGuests: true,
    },
    {
      title: 'Dance floor peak hour',
      durationMin: 75,
      owner: 'dj',
      cue: 'Take crowd requests and close on a high.',
    },
  ],
  meetup: [
    {
      title: 'Check-in & name tags',
      durationMin: 25,
      owner: 'volunteer',
      cue: 'Greet first-timers and point to seats.',
      scalesWithGuests: true,
    },
    {
      title: 'Welcome & community intro',
      durationMin: 15,
      owner: 'host',
      cue: 'Share Wi-Fi, agenda, and code of conduct.',
    },
    {
      title: 'Lightning talks & demos',
      durationMin: 50,
      owner: 'host',
      cue: 'Enforce crisp 10-minute slots.',
    },
    {
      title: 'Open Q&A & snacks',
      durationMin: 35,
      owner: 'caterer',
      cue: 'Put out pizza/samosas and cold drinks.',
    },
    {
      title: 'Networking & venue close',
      durationMin: 30,
      owner: 'volunteer',
      cue: 'Collect badges and tidy chairs.',
    },
  ],
  other: [
    {
      title: 'Setup & final checks',
      durationMin: 45,
      owner: 'volunteer',
      cue: 'Verify seating, sound, and signage.',
    },
    {
      title: 'Guest welcome',
      durationMin: 30,
      owner: 'host',
      cue: 'Open doors and greet early arrivals.',
    },
    {
      title: 'Main programme',
      durationMin: 75,
      owner: 'host',
      cue: 'Keep transitions tight between segments.',
    },
    {
      title: 'Refreshments & meal',
      durationMin: 60,
      owner: 'caterer',
      cue: 'Serve food promptly after main slot.',
      scalesWithGuests: true,
    },
    {
      title: 'Wrap-up & teardown',
      durationMin: 30,
      owner: 'volunteer',
      cue: 'Thank guests and pack equipment.',
    },
  ],
};

/**
 * Parses an optional `HH:MM` start time into minutes since midnight (default 18:00).
 *
 * @param startTime - Optional 24-hour `HH:MM` string.
 * @returns Minutes since midnight (`0..1439`).
 */
export function parseStartTimeMin(startTime?: string): number {
  if (!startTime) return DEFAULT_START_MIN;
  const match = /^(\d{1,2}):(\d{2})$/.exec(startTime.trim());
  if (!match?.[1] || !match[2]) return DEFAULT_START_MIN;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return DEFAULT_START_MIN;
  return hours * MINUTES_PER_HOUR + mins;
}

/**
 * Formats minutes since midnight as a readable 12-hour clock label (e.g. `6:30 PM`).
 *
 * @param totalMin - Minutes since midnight (wraps past midnight cleanly).
 * @returns Formatted 12-hour time string.
 */
export function formatClockMin(totalMin: number): string {
  const normalized = ((Math.round(totalMin) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const h24 = Math.floor(normalized / MINUTES_PER_HOUR);
  const mins = normalized % MINUTES_PER_HOUR;
  const suffix = h24 >= NOON_HOUR ? 'PM' : 'AM';
  const h12 = h24 % NOON_HOUR === 0 ? NOON_HOUR : h24 % NOON_HOUR;
  return `${String(h12)}:${String(mins).padStart(2, '0')} ${suffix}`;
}

/**
 * Formats a non-negative duration in seconds as `mm:ss`.
 *
 * @param seconds - Countdown seconds.
 * @returns Formatted `mm:ss` string.
 */
export function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.round(seconds));
  const mins = Math.floor(clamped / SECONDS_PER_MINUTE);
  const secs = clamped % SECONDS_PER_MINUTE;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Derives a clean guest-facing event title from `EventInput`.
 *
 * @param input - Event input.
 * @returns Short readable title.
 */
export function deriveEventTitle(input: EventInput): string {
  const notes = input.notes?.trim() ?? '';
  if (notes.length >= 4 && notes.length <= MAX_TITLE_NOTES) return notes;
  const city = input.city?.trim();
  const typeLabel = input.eventType.charAt(0).toUpperCase() + input.eventType.slice(1);
  return city ? `${city} ${typeLabel}` : `${typeLabel} Celebration`;
}

/**
 * Generates a realistic minute-by-minute event-day run sheet scaled to guest count.
 *
 * @param input - Event input (eventType, guests, optional startTime).
 * @returns Ordered array of {@link RunSheetItem}.
 */
export function generateRunSheet(
  input: Pick<EventInput, 'eventType' | 'guests' | 'startTime'>,
): readonly RunSheetItem[] {
  const list = TEMPLATES[input.eventType];
  const extraMin =
    input.guests >= LARGE_CROWD
      ? LARGE_SCALE_MIN
      : input.guests >= MEDIUM_CROWD
        ? MEDIUM_SCALE_MIN
        : 0;
  let cursor = parseStartTimeMin(input.startTime);
  return list.map((tpl, index) => {
    const durationMin = tpl.durationMin + (tpl.scalesWithGuests ? extraMin : 0);
    const item: RunSheetItem = {
      id: `rs-${String(index + 1)}`,
      title: tpl.title,
      startMin: cursor,
      durationMin,
      owner: tpl.owner,
      cue: tpl.cue,
    };
    cursor += durationMin;
    return item;
  });
}

/**
 * Shifts the start times of items at or after `fromIndex` by `deltaMin` minutes.
 *
 * @param items - Current run sheet.
 * @param fromIndex - First item index to shift.
 * @param deltaMin - Signed minute offset (e.g. `+10` or `-5`).
 * @returns New run sheet with shifted start times.
 */
export function shiftRunSheet(
  items: readonly RunSheetItem[],
  fromIndex: number,
  deltaMin: number,
): readonly RunSheetItem[] {
  return items.map((item, idx) =>
    idx < fromIndex ? item : { ...item, startMin: item.startMin + deltaMin },
  );
}

function resolveStatuses(
  items: readonly RunSheetItem[],
  doneIds: ReadonlySet<string>,
  nowMin: number,
): { readonly statuses: RunSheetStatus[]; readonly activeIndex: number } {
  const statuses: RunSheetStatus[] = [];
  let activeIndex = -1;
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item) continue;
    if (doneIds.has(item.id) || nowMin >= item.startMin + item.durationMin) {
      statuses.push('done');
    } else if (activeIndex === -1) {
      activeIndex = i;
      statuses.push('active');
    } else {
      statuses.push('upcoming');
    }
  }
  return { statuses, activeIndex };
}

/**
 * Computes the current NOW/NEXT live snapshot for a given time in minutes since midnight.
 *
 * @param items - Current run sheet.
 * @param doneIds - Set of item ids manually marked done.
 * @param nowMin - Current (or simulated) minutes since midnight (may include fractional seconds).
 * @returns Computed live snapshot for live-mode display.
 */
export function computeLiveSnapshot(
  items: readonly RunSheetItem[],
  doneIds: ReadonlySet<string>,
  nowMin: number,
): LiveSnapshot {
  const { statuses, activeIndex } = resolveStatuses(items, doneIds, nowMin);
  const activeItem = activeIndex >= 0 ? (items[activeIndex] ?? null) : null;
  const nextItem = activeIndex >= 0 ? (items[activeIndex + 1] ?? null) : null;
  if (!activeItem) {
    return {
      activeIndex: -1,
      activeItem: null,
      nextItem: null,
      minutesLeft: 0,
      progressPct: PERCENT_SCALE,
      nextStartsInSec: 0,
      statuses,
    };
  }
  const elapsed = Math.max(0, nowMin - activeItem.startMin);
  const progressPct = Math.min(
    PERCENT_SCALE,
    Math.round((elapsed / Math.max(1, activeItem.durationMin)) * PERCENT_SCALE),
  );
  const minutesLeft = Math.max(0, Math.ceil(activeItem.startMin + activeItem.durationMin - nowMin));
  const nextStartsInSec = nextItem
    ? Math.max(0, Math.round((nextItem.startMin - nowMin) * SECONDS_PER_MINUTE))
    : 0;
  return { activeIndex, activeItem, nextItem, minutesLeft, progressPct, nextStartsInSec, statuses };
}
