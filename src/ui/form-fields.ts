/**
 * @module ui/form-fields
 * Accessible form-field DOM builders for the event planner form.
 * Every input has an explicit `<label>` and `aria-describedby` error slot.
 */
import { EVENT } from '../config';
import { EVENT_TYPES, UI } from './constants';
import { el } from './dom';
import type { FormErrors } from './form-validate';
import { addYearsIso, formatEventType, todayIso } from './format';

/** References to all interactive controls and error slots inside the form. */
export interface FormFields {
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

function buildFieldWrap(
  id: string,
  labelText: string,
  control: HTMLElement,
  extra?: HTMLElement,
): { readonly wrap: HTMLElement; readonly errorEl: HTMLElement } {
  const wrap = el('div', { className: 'field' });
  const labelRow = el('div', { className: 'field-header' });
  labelRow.append(el('label', { className: 'field-label', text: labelText, attrs: { for: id } }));
  if (extra) labelRow.append(extra);
  const errorId = `${id}-error`;
  const errorEl = el('p', { className: 'field-error', id: errorId, attrs: { role: 'alert' } });
  control.setAttribute('aria-describedby', errorId);
  wrap.append(labelRow, control, errorEl);
  return { wrap, errorEl };
}

function buildSelectField() {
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

function buildInputField(
  id: string,
  name: string,
  label: string,
  type: 'date' | 'number',
  attrs: Readonly<Record<string, string>>,
) {
  const input = el('input', {
    className: 'field-control',
    id,
    attrs: { type, name, ...attrs },
  });
  const { wrap, errorEl } = buildFieldWrap(id, label, input);
  return { wrap, input, errorEl };
}

function buildNotesField() {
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

function buildActionRow() {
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

function buildNumericInputs() {
  const budgetField = buildInputField('event-budget', 'budget', 'Budget (₹)', 'number', {
    min: String(EVENT.minBudget),
    max: String(EVENT.maxBudget),
    step: String(UI.budgetStepRupees),
    placeholder: String(UI.exampleBudget),
    inputmode: 'numeric',
    required: '',
  });
  const guestsField = buildInputField('event-guests', 'guests', 'Guests', 'number', {
    min: String(EVENT.minGuests),
    max: String(EVENT.maxGuests),
    step: '1',
    placeholder: String(UI.exampleGuests),
    inputmode: 'numeric',
    required: '',
  });
  return { budgetField, guestsField };
}

function buildDateField() {
  const today = todayIso();
  return buildInputField('event-date', 'eventDate', 'Event date', 'date', {
    min: today,
    max: addYearsIso(today, EVENT.maxYearsAhead),
    required: '',
  });
}

/**
 * Builds the complete event form element tree and returns typed field handles.
 * @returns The `<form>` element and `FormFields` references.
 */
export function buildFormElements(): {
  readonly form: HTMLFormElement;
  readonly fields: FormFields;
} {
  const form = el('form', { className: 'planner-form', attrs: { novalidate: '' } });
  const grid = el('div', { className: 'form-grid' });
  const typeField = buildSelectField();
  const dateField = buildDateField();
  const { budgetField, guestsField } = buildNumericInputs();
  const notesField = buildNotesField();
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
