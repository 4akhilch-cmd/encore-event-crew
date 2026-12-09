/**
 * @module ui/form-validate
 * Pure client-side validation of event form inputs against `EVENT` limits.
 * Shared by both the interactive form and shareable URL-hash hydration.
 */
import { EVENT } from '../config';
import type { EventInput, EventType } from '../core/types';
import { EVENT_TYPES } from './constants';
import { addYearsIso, formatRupees } from './format';

/** Field-level validation errors keyed by form field name. */
export interface FormErrors {
  readonly eventType?: string;
  readonly eventDate?: string;
  readonly budget?: string;
  readonly guests?: string;
  readonly notes?: string;
}

/** Raw string values collected from the event form controls. */
export interface RawEventForm {
  readonly eventType: string;
  readonly eventDate: string;
  readonly budget: string;
  readonly guests: string;
  readonly notes: string;
}

interface NumericCheck {
  readonly value: number;
  readonly error?: string;
}

function validateNumericBounds(
  raw: string,
  min: number,
  max: number,
  unitLabel: string,
  formatBound: (n: number) => string,
): NumericCheck {
  const num = Number(raw);
  if (!raw.trim() || !Number.isInteger(num)) {
    return { value: 0, error: `Enter a whole ${unitLabel}.` };
  }
  if (num < min || num > max) {
    return { value: num, error: `Must be between ${formatBound(min)} and ${formatBound(max)}.` };
  }
  return { value: num };
}

function validateDateBound(eventDate: string, today: string): string | undefined {
  if (!eventDate) return 'Choose an event date.';
  const maxDate = addYearsIso(today, EVENT.maxYearsAhead);
  if (eventDate < today || eventDate > maxDate) {
    return `Date must be between ${today} and ${maxDate}.`;
  }
  return undefined;
}

function collectErrors(
  raw: RawEventForm,
  today: string,
): {
  readonly budget: number;
  readonly guests: number;
  readonly notes: string;
  readonly errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  if (!EVENT_TYPES.includes(raw.eventType as EventType)) {
    errors['eventType'] = 'Choose a valid event type.';
  }
  const dateErr = validateDateBound(raw.eventDate, today);
  if (dateErr) errors['eventDate'] = dateErr;
  const budget = validateNumericBounds(
    raw.budget,
    EVENT.minBudget,
    EVENT.maxBudget,
    'rupee amount',
    formatRupees,
  );
  if (budget.error) errors['budget'] = budget.error;
  const guests = validateNumericBounds(
    raw.guests,
    EVENT.minGuests,
    EVENT.maxGuests,
    'number of guests',
    String,
  );
  if (guests.error) errors['guests'] = guests.error;
  const notes = raw.notes.trim();
  if (notes.length > EVENT.maxNotesChars) {
    errors['notes'] = `Notes must be ${String(EVENT.maxNotesChars)} characters or fewer.`;
  }
  return { budget: budget.value, guests: guests.value, notes, errors };
}

/**
 * Validates raw event form values against `EVENT` limits.
 * @param raw Raw form string fields.
 * @param today Client local ISO date (`YYYY-MM-DD`).
 * @returns Validated `EventInput` (or `null`) alongside field-level errors.
 */
export function validateEventForm(
  raw: RawEventForm,
  today: string,
): { readonly input: EventInput | null; readonly errors: FormErrors } {
  const checked = collectErrors(raw, today);
  if (Object.keys(checked.errors).length > 0) return { input: null, errors: checked.errors };
  return {
    input: {
      eventType: raw.eventType as EventType,
      eventDate: raw.eventDate,
      budget: checked.budget,
      guests: checked.guests,
      today,
      ...(checked.notes ? { notes: checked.notes } : {}),
    },
    errors: {},
  };
}
