/**
 * @module ui/form
 * Interactive event-input form section with inline accessible validation,
 * live notes counter, one-click example preset, and share-link hydration.
 */
import { EVENT, EXAMPLE_EXTRAS } from '../config';
import type { ParsedBriefFields, ParsedBriefKey } from '../core/ag1/parse-brief';
import type { EventInput } from '../core/types';
import { registerReplanHandler, setActivePlan } from './ag1/plan-store';
import { createTellCrewBox } from './ag1/tell-crew';
import { UI } from './constants';
import { el } from './dom';
import { buildJaaliCorners, buildPaisleyWatermark } from './festive';
import { buildFormElements, type FormFields } from './form-fields';
import { type FormErrors, type RawEventForm, validateEventForm } from './form-validate';
import { addDaysIso, todayIso } from './format';
import { applyOccasionTheme, bindOccasionThemeToForm } from './occasion-theme';

export type { FormErrors, RawEventForm };
export { validateEventForm };

/** Mounted form controller exposed to the parent application. */
export interface EventFormHandle {
  readonly section: HTMLElement;
  setBusy(busy: boolean): void;
  setValues(input: EventInput): void;
}

function readSelectedVenue(radios: readonly HTMLInputElement[]): string {
  return radios.find((r) => r.checked)?.value ?? '';
}

function setSelectedVenue(radios: readonly HTMLInputElement[], value: string): void {
  for (const radio of radios) {
    radio.checked = radio.value === value;
  }
}

function readRawForm(fields: FormFields): RawEventForm {
  return {
    eventType: fields.eventType.value,
    eventDate: fields.eventDate.value,
    budget: fields.budget.value,
    guests: fields.guests.value,
    city: fields.city.value,
    venue: readSelectedVenue(fields.venueRadios),
    startTime: fields.startTime.value,
    notes: fields.notes.value,
  };
}

function populateFormValues(fields: FormFields, input: EventInput): void {
  const notes = input.notes ?? '';
  fields.eventType.value = input.eventType;
  applyOccasionTheme(input.eventType);
  fields.eventType.dispatchEvent(new Event('change'));
  fields.eventDate.value = input.eventDate;
  fields.budget.value = String(input.budget);
  fields.guests.value = String(input.guests);
  fields.city.value = input.city ?? '';
  setSelectedVenue(fields.venueRadios, input.venue ?? '');
  fields.startTime.value = input.startTime ?? '';
  fields.notes.value = notes;
  fields.counter.textContent = `${String(notes.length)} / ${String(EVENT.maxNotesChars)}`;
}

function buildExampleInput(today: string): EventInput {
  return {
    eventType: 'wedding',
    eventDate: addDaysIso(today, UI.exampleDaysAhead),
    budget: UI.exampleBudget,
    guests: UI.exampleGuests,
    city: EXAMPLE_EXTRAS.city,
    venue: EXAMPLE_EXTRAS.venue,
    startTime: EXAMPLE_EXTRAS.startTime,
    notes: UI.exampleNotes,
    today,
  };
}

function applyErrors(fields: FormFields, errors: FormErrors): void {
  const entries: readonly [keyof FormErrors, HTMLElement][] = [
    ['eventType', fields.eventType],
    ['eventDate', fields.eventDate],
    ['budget', fields.budget],
    ['guests', fields.guests],
    ['city', fields.city],
    ['venue', fields.venueRadios[0] ?? fields.city],
    ['startTime', fields.startTime],
    ['notes', fields.notes],
  ];
  let firstInvalid: HTMLElement | null = null;
  for (const [key, control] of entries) {
    const msg = errors[key] ?? '';
    fields.errors[key].textContent = msg;
    if (msg) {
      control.setAttribute('aria-invalid', 'true');
      firstInvalid ??= control;
    } else {
      control.removeAttribute('aria-invalid');
    }
  }
  firstInvalid?.focus();
}

function highlightOrigin(control: HTMLElement, origin: 'parser' | 'ai' | undefined): void {
  control.classList.remove('ag1-filled-parser', 'ag1-filled-ai');
  if (origin === 'parser') control.classList.add('ag1-filled-parser');
  if (origin === 'ai') control.classList.add('ag1-filled-ai');
}

function applyParsedBrief(
  fields: FormFields,
  parsed: ParsedBriefFields,
  origins: Partial<Record<ParsedBriefKey, 'parser' | 'ai'>>,
): void {
  if (parsed.eventType) {
    fields.eventType.value = parsed.eventType;
    applyOccasionTheme(parsed.eventType);
    fields.eventType.dispatchEvent(new Event('change'));
  }
  if (parsed.eventDate) fields.eventDate.value = parsed.eventDate;
  if (parsed.budget !== undefined) fields.budget.value = String(parsed.budget);
  if (parsed.guests !== undefined) fields.guests.value = String(parsed.guests);
  if (parsed.city) fields.city.value = parsed.city;
  if (parsed.venue) setSelectedVenue(fields.venueRadios, parsed.venue);
  if (parsed.startTime) fields.startTime.value = parsed.startTime;
  highlightOrigin(fields.eventType, origins.eventType);
  highlightOrigin(fields.eventDate, origins.eventDate);
  highlightOrigin(fields.budget, origins.budget);
  highlightOrigin(fields.guests, origins.guests);
  highlightOrigin(fields.city, origins.city);
  highlightOrigin(fields.startTime, origins.startTime);
  applyErrors(fields, {});
}

function wireFormListeners(
  form: HTMLFormElement,
  fields: FormFields,
  onSubmit: (input: EventInput) => void,
): void {
  registerReplanHandler((nextInput) => {
    populateFormValues(fields, nextInput);
    applyErrors(fields, {});
    setActivePlan(null);
    onSubmit(nextInput);
  });
  bindOccasionThemeToForm(fields.eventType);
  fields.notes.addEventListener('input', () => {
    fields.counter.textContent = `${String(fields.notes.value.length)} / ${String(EVENT.maxNotesChars)}`;
  });
  fields.exampleBtn.addEventListener('click', () => {
    populateFormValues(fields, buildExampleInput(todayIso()));
    applyErrors(fields, {});
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const { input, errors } = validateEventForm(readRawForm(fields), todayIso());
    applyErrors(fields, errors);
    if (input) {
      setActivePlan(null);
      onSubmit(input);
    }
  });
}

function buildFormHeader(): HTMLElement {
  const header = el('div', { className: 'form-header' });
  header.append(
    el('p', { className: 'step-kicker', text: 'Step 01 · Your event' }),
    el('h2', {
      className: 'panel-heading form-title',
      id: 'form-heading',
      text: 'Tell us about your event',
    }),
    el('p', {
      className: 'form-intro',
      text: 'Fill in four details below, or try the example.',
    }),
  );
  return header;
}

/**
 * Creates the event-input form section and wires submit & example handlers.
 * @param onSubmit Callback invoked with a validated `EventInput`.
 * @returns Handle exposing the section element, busy state, and value hydration.
 */
export function createEventForm(onSubmit: (input: EventInput) => void): EventFormHandle {
  const section = el('section', {
    className: 'panel form-panel',
    attrs: { 'aria-labelledby': 'form-heading' },
  });
  const { form, fields } = buildFormElements();
  const crewBox = createTellCrewBox({
    applyParsedFields: (parsed, origins) => {
      applyParsedBrief(fields, parsed, origins);
    },
  });
  wireFormListeners(form, fields, onSubmit);
  section.append(buildJaaliCorners(), buildPaisleyWatermark(), buildFormHeader(), crewBox, form);
  return {
    section,
    setBusy(busy: boolean) {
      fields.submitBtn.disabled = busy;
      fields.exampleBtn.disabled = busy;
      fields.submitBtn.textContent = busy ? 'Agents working…' : 'Plan my event';
    },
    setValues(input: EventInput) {
      populateFormValues(fields, input);
      applyErrors(fields, {});
    },
  };
}
