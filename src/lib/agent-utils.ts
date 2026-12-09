/**
 * @module lib/agent-utils
 * Shared server-side helpers for the agent API endpoints.
 */
import { EVENT } from '../config';
import { addDays, clampDate } from '../core/dates';
import type { EventInput } from '../core/types';

const ISO_DATE_LENGTH = 10;

/**
 * Clamps client-supplied `today` to within `±EVENT.todayClampDays` of the
 * server's UTC date and ensures `eventDate` never precedes the clamped `today`.
 */
export function clampEventInputToday(input: EventInput, now: Date = new Date()): EventInput {
  const serverToday = now.toISOString().slice(0, ISO_DATE_LENGTH);
  const minToday = addDays(serverToday, -EVENT.todayClampDays);
  const maxToday = addDays(serverToday, EVENT.todayClampDays);
  const today = clampDate(input.today, minToday, maxToday);
  const eventDate = input.eventDate < today ? today : input.eventDate;
  return { ...input, today, eventDate };
}
