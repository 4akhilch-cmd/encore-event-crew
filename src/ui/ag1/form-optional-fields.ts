/**
 * @module ui/ag1/form-optional-fields
 * Accessible DOM builders for optional event fields: city (with Indian city datalist),
 * indoor/outdoor segmented radio group, and 24-hour start time input.
 */
import { EVENT, INDIAN_CITIES } from '../../config';
import { el } from '../dom';

/** Returned handles for the three optional event fields. */
export interface OptionalFieldNodes {
  readonly wraps: readonly HTMLElement[];
  readonly city: HTMLInputElement;
  readonly venueRadios: readonly HTMLInputElement[];
  readonly startTime: HTMLInputElement;
  readonly errors: {
    readonly city: HTMLElement;
    readonly venue: HTMLElement;
    readonly startTime: HTMLElement;
  };
}

const VENUE_OPTIONS: readonly { readonly value: string; readonly label: string }[] = [
  { value: '', label: 'Any' },
  { value: 'indoor', label: 'Indoor' },
  { value: 'outdoor', label: 'Outdoor' },
];

function buildLabeledInput(
  id: string,
  name: string,
  label: string,
  type: 'text' | 'time',
  attrs: Readonly<Record<string, string>>,
): { readonly wrap: HTMLElement; readonly input: HTMLInputElement; readonly errorEl: HTMLElement } {
  const wrap = el('div', { className: 'field' });
  const labelRow = el('div', { className: 'field-header' });
  labelRow.append(el('label', { className: 'field-label', text: label, attrs: { for: id } }));
  const errorId = `${id}-error`;
  const input = el('input', {
    className: 'field-control',
    id,
    attrs: { type, name, 'aria-describedby': errorId, ...attrs },
  });
  const errorEl = el('p', { className: 'field-error', id: errorId, attrs: { role: 'alert' } });
  wrap.append(labelRow, input, errorEl);
  return { wrap, input, errorEl };
}

function buildVenueFieldset(): {
  readonly wrap: HTMLElement;
  readonly radios: readonly HTMLInputElement[];
  readonly errorEl: HTMLElement;
} {
  const wrap = el('fieldset', { className: 'field ag1-venue-fieldset' });
  const legend = el('legend', { className: 'field-label', text: 'Venue (optional)' });
  const group = el('div', { className: 'ag1-venue-segment' });
  const radios: HTMLInputElement[] = [];
  for (const opt of VENUE_OPTIONS) {
    const id = `event-venue-${opt.value || 'any'}`;
    const radio = el('input', {
      className: 'ag1-venue-radio',
      id,
      attrs: {
        type: 'radio',
        name: 'venue',
        value: opt.value,
        ...(opt.value === '' ? { checked: '' } : {}),
      },
    });
    const label = el('label', { className: 'ag1-venue-opt', text: opt.label, attrs: { for: id } });
    const item = el('span', { className: 'ag1-venue-item' });
    item.append(radio, label);
    group.append(item);
    radios.push(radio);
  }
  const errorEl = el('p', {
    className: 'field-error',
    id: 'event-venue-error',
    attrs: { role: 'alert' },
  });
  wrap.append(legend, group, errorEl);
  return { wrap, radios, errorEl };
}

const VISIBLE_CITY_CHIPS = 8;

function buildMoreCitiesToggle(extraWrap: HTMLElement): HTMLButtonElement {
  const moreBtn = el('button', {
    className: 'city-more-btn',
    text: 'More cities',
    attrs: { type: 'button', 'aria-expanded': 'false' },
  });
  moreBtn.addEventListener('click', () => {
    const hidden = extraWrap.classList.toggle('is-hidden');
    moreBtn.setAttribute('aria-expanded', String(!hidden));
    moreBtn.textContent = hidden ? 'More cities' : 'Fewer cities';
  });
  return moreBtn;
}

function buildCityChipPicker(input: HTMLInputElement): HTMLElement {
  const wrap = el('div', {
    className: 'city-chip-picker',
    attrs: { role: 'group', 'aria-label': 'Popular Indian cities' },
  });
  const buttons: HTMLButtonElement[] = [];
  const extraWrap = el('div', { className: 'city-chip-extra is-hidden' });
  const syncPressed = (): void => {
    const current = input.value.trim().toLowerCase();
    for (const btn of buttons) {
      btn.setAttribute('aria-pressed', String(btn.textContent.toLowerCase() === current));
    }
  };
  INDIAN_CITIES.forEach((city, idx) => {
    const btn = el('button', {
      className: 'city-chip',
      text: city,
      attrs: { type: 'button', 'aria-pressed': 'false' },
    });
    btn.addEventListener('click', () => {
      input.value = city;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      syncPressed();
    });
    buttons.push(btn);
    if (idx < VISIBLE_CITY_CHIPS) wrap.append(btn);
    else extraWrap.append(btn);
  });
  input.addEventListener('input', syncPressed);
  input.addEventListener('focus', () => {
    input.select();
  });
  wrap.append(buildMoreCitiesToggle(extraWrap), extraWrap);
  return wrap;
}

/**
 * Builds the optional city, venue, and start-time form controls.
 * @returns Wrapper elements, input handles, and error slots.
 */
export function buildOptionalEventFields(): OptionalFieldNodes {
  const cityField = buildLabeledInput('event-city', 'city', 'City (optional)', 'text', {
    list: 'indian-cities-list',
    maxlength: String(EVENT.maxCityChars),
    placeholder: 'e.g. Pune',
    autocomplete: 'address-level2',
  });
  const datalist = el('datalist', { id: 'indian-cities-list' });
  for (const city of INDIAN_CITIES) {
    datalist.append(el('option', { attrs: { value: city } }));
  }
  cityField.wrap.classList.add('field-full');
  cityField.wrap.append(datalist, buildCityChipPicker(cityField.input));
  const venueField = buildVenueFieldset();
  const timeField = buildLabeledInput(
    'event-start-time',
    'startTime',
    'Start time (optional)',
    'time',
    {},
  );
  return {
    wraps: [cityField.wrap, venueField.wrap, timeField.wrap],
    city: cityField.input,
    venueRadios: venueField.radios,
    startTime: timeField.input,
    errors: {
      city: cityField.errorEl,
      venue: venueField.errorEl,
      startTime: timeField.errorEl,
    },
  };
}
