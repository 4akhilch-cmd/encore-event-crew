/**
 * @module ui/form
 * Accessible event-input form with client-side validation against `EVENT`
 * limits, live notes counter, and a one-click wedding example preset.
 */
import { EVENT } from '../config';
import type { EventInput, EventType } from '../core/types';
import { el } from './dom';
import { addDaysIso, addYearsIso, formatEventType, formatRupees, todayIso } from './format';

const EVENT_TYPES: readonly EventType[] = [
  'wedding',
  'birthday',
  'conference',
  'corporate',
  'party',
  'meetup',
  'other',
];

const EXAMPLE_DAYS_AHEAD = 75;
const EXAMPLE_BUDGET = 600_000;
const EXAMPLE_GUESTS = 150;
const BUDGET_STEP = 1_000;
const EXAMPLE_NOTES =
  'Evening outdoor reception with vegetarian catering, live acoustic music, and backup rain canopy.';

/** Field-level validation errors keyed by form field name. */
export interface FormErrors {
  readonly eventType?: string;
  readonly eventDate?: string;
  readonly budget?: string;
  readonly guests?: string;
  readonly notes?: string;
}

/** Mounted form controller exposed to the parent app. */
export interface EventFormHandle {
  readonly section: HTMLElement;
  setBusy(busy: boolean): void;
}

interface FormFields {
  readonly eventType: HTMLSelectElement;
  readonly eventDate: HTMLInputElement;
  readonly budget: HTMLInputElement;
  readonly guests: HTMLInputElement;
  readonly notes: HTMLTextAreaElement;
  readonly counter: HTMLElement;
  readonly submitBtn: HTMLButtonElement;
  readonly exampleBtn: HTMLButtonElement;
  readonly errors: Readonly<Record<keyof FormErrors, HTMLElement>>;
}

/** Raw string values collected from the event form controls. */
export interface RawEventForm {
  readonly eventType: string;
  readonly eventDate: string;
  readonly budget: string;
  readonly guests: string;
  readonly notes: string;
}

function validateNumericBounds(
  raw: string,
  min: number,
  max: number,
  unitLabel: string,
  formatBound: (n: number) => string,
): { readonly value: number; readonly error?: string } {
  const num = Number(raw);
  if (!raw.trim() || !Number.isInteger(num)) {
    return { value: 0, error: `Enter a whole ${unitLabel}.` };
  }
  if (num < min || num > max) {
    return {
      value: num,
      error: `Must be between ${formatBound(min)} and ${formatBound(max)}.`,
    };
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

function checkEventFields(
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

/** Validates raw form values against `EVENT` limits and returns input or errors. */
export function validateEventForm(
  raw: RawEventForm,
  today: string,
): { readonly input: EventInput | null; readonly errors: FormErrors } {
  const checked = checkEventFields(raw, today);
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

function buildFieldWrap(
  id: string,
  labelText: string,
  control: HTMLElement,
  extra?: HTMLElement,
): { readonly wrap: HTMLElement; readonly errorEl: HTMLElement } {
  const wrap = el('div', { className: 'field' });
  const labelRow = el('div', { className: 'field-header' });
  const label = el('label', { className: 'field-label', text: labelText, attrs: { for: id } });
  labelRow.append(label);
  if (extra) labelRow.append(extra);
  const errorId = `${id}-error`;
  const errorEl = el('p', {
    className: 'field-error',
    id: errorId,
    attrs: { role: 'alert' },
  });
  control.setAttribute('aria-describedby', errorId);
  wrap.append(labelRow, control, errorEl);
  return { wrap, errorEl };
}

function buildSelectField(): {
  readonly wrap: HTMLElement;
  readonly select: HTMLSelectElement;
  readonly errorEl: HTMLElement;
} {
  const select = el('select', {
    className: 'field-control',
    id: 'event-type',
    attrs: { name: 'eventType' },
  });
  for (const type of EVENT_TYPES) {
    select.append(el('option', { text: formatEventType(type), attrs: { value: type } }));
  }
  const { wrap, errorEl } = buildFieldWrap('event-type', 'Event type', select);
  return { wrap, select, errorEl };
}

function buildInputField(opts: {
  readonly id: string;
  readonly name: string;
  readonly label: string;
  readonly type: 'date' | 'number';
  readonly attrs: Readonly<Record<string, string>>;
}): {
  readonly wrap: HTMLElement;
  readonly input: HTMLInputElement;
  readonly errorEl: HTMLElement;
} {
  const input = el('input', {
    className: 'field-control',
    id: opts.id,
    attrs: { type: opts.type, name: opts.name, ...opts.attrs },
  });
  const { wrap, errorEl } = buildFieldWrap(opts.id, opts.label, input);
  return { wrap, input, errorEl };
}

function buildNotesField(): {
  readonly wrap: HTMLElement;
  readonly textarea: HTMLTextAreaElement;
  readonly counter: HTMLElement;
  readonly errorEl: HTMLElement;
} {
  const counter = el('span', {
    className: 'notes-counter',
    id: 'notes-counter',
    text: `0 / ${String(EVENT.maxNotesChars)}`,
    attrs: { 'aria-live': 'polite' },
  });
  const textarea = el('textarea', {
    className: 'field-control field-textarea',
    id: 'event-notes',
    attrs: {
      name: 'notes',
      rows: '3',
      maxlength: String(EVENT.maxNotesChars),
      placeholder: 'Venue vibe, dietary needs, must-have moments (optional)',
    },
  });
  const { wrap, errorEl } = buildFieldWrap('event-notes', 'Notes (optional)', textarea, counter);
  wrap.classList.add('field-full');
  textarea.setAttribute('aria-describedby', 'notes-counter event-notes-error');
  return { wrap, textarea, counter, errorEl };
}

function applyErrors(fields: FormFields, errors: FormErrors): void {
  const entries: readonly [keyof FormErrors, HTMLElement][] = [
    ['eventType', fields.eventType],
    ['eventDate', fields.eventDate],
    ['budget', fields.budget],
    ['guests', fields.guests],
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

function fillExample(fields: FormFields): void {
  const today = todayIso();
  fields.eventType.value = 'wedding';
  fields.eventDate.value = addDaysIso(today, EXAMPLE_DAYS_AHEAD);
  fields.budget.value = String(EXAMPLE_BUDGET);
  fields.guests.value = String(EXAMPLE_GUESTS);
  fields.notes.value = EXAMPLE_NOTES;
  fields.counter.textContent = `${String(EXAMPLE_NOTES.length)} / ${String(EVENT.maxNotesChars)}`;
  applyErrors(fields, {});
}

function buildActionRow(): {
  readonly actions: HTMLElement;
  readonly submitBtn: HTMLButtonElement;
  readonly exampleBtn: HTMLButtonElement;
} {
  const actions = el('div', { className: 'form-actions' });
  const submitBtn = el('button', {
    className: 'btn btn-primary',
    text: 'Plan my event',
    attrs: { type: 'submit' },
  });
  const exampleBtn = el('button', {
    className: 'btn btn-secondary',
    text: 'Try an example',
    attrs: { type: 'button' },
  });
  actions.append(submitBtn, exampleBtn);
  return { actions, submitBtn, exampleBtn };
}

function buildBudgetAndGuestsFields() {
  return {
    budgetField: buildInputField({
      id: 'event-budget',
      name: 'budget',
      label: 'Budget (₹)',
      type: 'number',
      attrs: {
        min: String(EVENT.minBudget),
        max: String(EVENT.maxBudget),
        step: String(BUDGET_STEP),
        placeholder: '600000',
        inputmode: 'numeric',
        required: '',
      },
    }),
    guestsField: buildInputField({
      id: 'event-guests',
      name: 'guests',
      label: 'Guests',
      type: 'number',
      attrs: {
        min: String(EVENT.minGuests),
        max: String(EVENT.maxGuests),
        step: '1',
        placeholder: '150',
        inputmode: 'numeric',
        required: '',
      },
    }),
  };
}

function buildCoreFields(today: string, maxDate: string) {
  return {
    typeField: buildSelectField(),
    dateField: buildInputField({
      id: 'event-date',
      name: 'eventDate',
      label: 'Event date',
      type: 'date',
      attrs: { min: today, max: maxDate, required: '' },
    }),
    ...buildBudgetAndGuestsFields(),
    notesField: buildNotesField(),
  };
}

function buildFormElements(): { readonly form: HTMLFormElement; readonly fields: FormFields } {
  const today = todayIso();
  const maxDate = addYearsIso(today, EVENT.maxYearsAhead);
  const form = el('form', { className: 'planner-form', attrs: { novalidate: '' } });
  const grid = el('div', { className: 'form-grid' });
  const { typeField, dateField, budgetField, guestsField, notesField } = buildCoreFields(
    today,
    maxDate,
  );
  grid.append(typeField.wrap, dateField.wrap, budgetField.wrap, guestsField.wrap, notesField.wrap);
  const { actions, submitBtn, exampleBtn } = buildActionRow();
  form.append(grid, actions);
  return {
    form,
    fields: {
      eventType: typeField.select,
      eventDate: dateField.input,
      budget: budgetField.input,
      guests: guestsField.input,
      notes: notesField.textarea,
      counter: notesField.counter,
      submitBtn,
      exampleBtn,
      errors: {
        eventType: typeField.errorEl,
        eventDate: dateField.errorEl,
        budget: budgetField.errorEl,
        guests: guestsField.errorEl,
        notes: notesField.errorEl,
      },
    },
  };
}

function readRawForm(fields: FormFields): RawEventForm {
  return {
    eventType: fields.eventType.value,
    eventDate: fields.eventDate.value,
    budget: fields.budget.value,
    guests: fields.guests.value,
    notes: fields.notes.value,
  };
}

/** Creates the event-input form section and wires submit & example handlers. */
export function createEventForm(onSubmit: (input: EventInput) => void): EventFormHandle {
  const section = el('section', {
    className: 'panel form-panel',
    attrs: { 'aria-labelledby': 'form-heading' },
  });
  const heading = el('h2', { className: 'sr-only', id: 'form-heading', text: 'Event details' });
  const { form, fields } = buildFormElements();

  fields.notes.addEventListener('input', () => {
    fields.counter.textContent = `${String(fields.notes.value.length)} / ${String(EVENT.maxNotesChars)}`;
  });
  fields.exampleBtn.addEventListener('click', () => {
    fillExample(fields);
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const { input, errors } = validateEventForm(readRawForm(fields), todayIso());
    applyErrors(fields, errors);
    if (input) onSubmit(input);
  });

  section.append(heading, form);
  return {
    section,
    setBusy(busy: boolean) {
      fields.submitBtn.disabled = busy;
      fields.exampleBtn.disabled = busy;
      fields.submitBtn.textContent = busy ? 'Agents working…' : 'Plan my event';
    },
  };
}
