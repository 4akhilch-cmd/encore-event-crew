/**
 * @module core/check-rules-input
 * Declarative rule-table entries (`{ code, severity, workstream, test }`)
 * for `EventInput` feasibility warnings (`SHORT_NOTICE`, `LOW_BUDGET_PER_GUEST`).
 */
import { BUDGET_SHARES, EVENT, MIN_CATERING_PER_GUEST } from '../config';
import { defineRule, type RuleSpec } from './check-rule-engine';
import { daysBetween, isIsoDate } from './dates';
import { formatInr } from './text-utils';
import type { EventInput } from './types';

/** Checks whether the event is under `EVENT.shortNoticeDays` away. */
function testShortNotice(input: EventInput): string | null {
  if (!isIsoDate(input.today) || !isIsoDate(input.eventDate)) return null;
  const days = daysBetween(input.today, input.eventDate);
  if (days >= EVENT.shortNoticeDays) return null;
  const clamped = Math.max(0, days);
  return `Short notice: only ${String(clamped)} day${clamped === 1 ? '' : 's'} until your ${input.eventType} (under ${String(EVENT.shortNoticeDays)} days).`;
}

/** Checks whether total budget per guest can comfortably support baseline catering. */
function testLowBudgetPerGuest(input: EventInput): string | null {
  const perGuest = input.budget / Math.max(EVENT.minGuests, input.guests);
  const minCatering = MIN_CATERING_PER_GUEST[input.eventType];
  const recommended = Math.ceil(minCatering / BUDGET_SHARES[input.eventType].Catering);
  if (perGuest >= recommended) return null;
  return `Budget averages ₹${formatInr(Math.floor(perGuest))} per guest — tight for a ${input.eventType} (recommend ≥₹${formatInr(recommended)} per guest so catering meets ₹${formatInr(minCatering)}/guest).`;
}

/** Rule `SHORT_NOTICE`: warns when event date is under `EVENT.shortNoticeDays` away. */
export const SHORT_NOTICE_RULE = defineRule('SHORT_NOTICE', 'warning', 'schedule', testShortNotice);

/** Rule `LOW_BUDGET_PER_GUEST`: warns when total budget per guest squeezes baseline catering. */
export const LOW_BUDGET_PER_GUEST_RULE = defineRule(
  'LOW_BUDGET_PER_GUEST',
  'warning',
  'budget',
  testLowBudgetPerGuest,
);

/** Ordered declarative rule table for `EventInput` feasibility warnings. */
export const INPUT_RULES: readonly RuleSpec<EventInput>[] = [
  SHORT_NOTICE_RULE,
  LOW_BUDGET_PER_GUEST_RULE,
];
