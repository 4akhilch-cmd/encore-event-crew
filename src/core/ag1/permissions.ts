/**
 * @module core/ag1/permissions
 * Declarative Indian event permissions & compliance rule table driven by
 * guests, eventType, venue, and startTime, with lead times and overdue flags.
 */
import { addDays } from '../dates';
import type { EventInput } from '../types';

/** Required local-authority disclaimer shown on the Permissions tab. */
export const PERMISSIONS_DISCLAIMER = 'Rules vary by city; confirm with local authorities.';

/** One applicable permission or compliance item computed for an event. */
export interface PermissionItem {
  readonly id: string;
  readonly title: string;
  readonly why: string;
  readonly leadTimeDays: number;
  readonly dueDate: string;
  readonly overdue: boolean;
}

interface PermissionRule {
  readonly id: string;
  readonly title: string;
  readonly leadTimeDays: number;
  readonly match: (input: EventInput) => string | null;
}

const LARGE_POLICE_GUESTS = 200;
const PUBLIC_EVENT_POLICE_GUESTS = 150;
const INDOOR_FIRE_GUESTS = 150;
const MEGA_CROWD_GUESTS = 300;
const CATERING_FSSAI_GUESTS = 20;
const LATE_EVENING_HOUR = 18;
const ALCOHOL_RE = /\b(bar|cocktail|liquor|alcohol|drinks|wine|beer|spirits)\b/i;

function parseStartHour(startTime: string | undefined): number | null {
  if (!startTime) return null;
  const h = Number(startTime.slice(0, 2));
  return Number.isFinite(h) ? h : null;
}

const PERMISSION_RULES: readonly PermissionRule[] = [
  {
    id: 'venue-booking-letter',
    title: 'Venue booking confirmation & house-rules letter',
    leadTimeDays: 30,
    match: (input) =>
      `Required for every ${input.eventType} to lock access hours, power backup, and vendor entry.`,
  },
  {
    id: 'fssai-caterer',
    title: 'Caterer FSSAI registration & food-safety check',
    leadTimeDays: 21,
    match: (input) =>
      input.guests >= CATERING_FSSAI_GUESTS
        ? `Applies because you are serving food to ${String(input.guests)} guests — verify active FSSAI licence.`
        : null,
  },
  {
    id: 'police-intimation',
    title: 'Local police station intimation / gathering NOC',
    leadTimeDays: 14,
    match: (input) => {
      if (input.guests >= LARGE_POLICE_GUESTS) {
        return `Applies for gatherings of ${String(LARGE_POLICE_GUESTS)}+ guests (${String(input.guests)} planned).`;
      }
      if (
        (input.eventType === 'conference' || input.eventType === 'party') &&
        input.guests >= PUBLIC_EVENT_POLICE_GUESTS
      ) {
        return `Applies to ${input.eventType} gatherings of ${String(PUBLIC_EVENT_POLICE_GUESTS)}+ guests.`;
      }
      return null;
    },
  },
  {
    id: 'loudspeaker-10pm',
    title: 'Loudspeaker / amplified sound permit & 10 PM outdoor cut-off',
    leadTimeDays: 14,
    match: (input) => {
      const hour = parseStartHour(input.startTime);
      if (input.venue === 'outdoor') {
        return hour !== null && hour >= LATE_EVENING_HOUR
          ? `Outdoor event starting at ${input.startTime ?? ''} — outdoor amplified sound must stop at 10:00 PM.`
          : 'Outdoor venue selected — amplified sound requires local police permission and a strict 10:00 PM cut-off.';
      }
      if (hour !== null && hour >= LATE_EVENING_HOUR && input.venue === undefined) {
        return `Evening start (${input.startTime ?? ''}) with unspecified venue — if outdoors, amplified sound cuts off at 10:00 PM.`;
      }
      return null;
    },
  },
  {
    id: 'fire-noc',
    title: 'Fire safety NOC & emergency-exit inspection',
    leadTimeDays: 21,
    match: (input) => {
      if (input.venue === 'indoor' && input.guests >= INDOOR_FIRE_GUESTS) {
        return `Indoor crowd of ${String(input.guests)} guests (${String(INDOOR_FIRE_GUESTS)}+ threshold) — confirm venue fire NOC and clear exits.`;
      }
      if (input.guests >= MEGA_CROWD_GUESTS) {
        return `Large crowd of ${String(input.guests)} guests — verify fire extinguishers, electrical load, and emergency access.`;
      }
      return null;
    },
  },
  {
    id: 'liquor-licence',
    title: 'One-day temporary liquor licence (if serving alcohol)',
    leadTimeDays: 15,
    match: (input) => {
      const mentionsAlcohol = ALCOHOL_RE.test(input.notes ?? '');
      if (mentionsAlcohol) {
        return 'Your notes mention bar/drinks — a state excise one-day liquor permit is required if serving alcohol.';
      }
      if (
        input.eventType === 'wedding' ||
        input.eventType === 'party' ||
        input.eventType === 'corporate'
      ) {
        return `Common for ${input.eventType} events — skip if dry, otherwise apply for a state excise one-day permit.`;
      }
      return null;
    },
  },
  {
    id: 'traffic-parking',
    title: 'Traffic & valet parking coordination note',
    leadTimeDays: 14,
    match: (input) =>
      input.guests >= MEGA_CROWD_GUESTS
        ? `Applies for ${String(MEGA_CROWD_GUESTS)}+ guests (${String(input.guests)} planned) — arrange valet marshals and traffic-police intimation.`
        : null,
  },
];

/**
 * Evaluates applicable Indian event permissions and computes due dates back
 * from `input.eventDate`, flagging overdue items against `input.today`.
 * @param input Event planning parameters.
 * @returns Ordered list of applicable {@link PermissionItem} entries.
 */
export function evaluatePermissions(input: EventInput): readonly PermissionItem[] {
  const items: PermissionItem[] = [];
  for (const rule of PERMISSION_RULES) {
    const why = rule.match(input);
    if (!why) continue;
    const dueDate = addDays(input.eventDate, -rule.leadTimeDays);
    items.push({
      id: rule.id,
      title: rule.title,
      why,
      leadTimeDays: rule.leadTimeDays,
      dueDate,
      overdue: dueDate < input.today,
    });
  }
  return items;
}
