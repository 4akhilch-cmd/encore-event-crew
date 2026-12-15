/**
 * @module ui/ag1/tab-date-check
 * "Date check" Results tab — shows Indian holiday/festival clashes (±3 days),
 * city-aware monsoon & exam/wedding season notes, demand pressure, and 3 better
 * nearby dates with one-click "Use this date" re-planning.
 */
import { INDIAN_CITIES } from '../../config';
import { evaluateDateCheck, type DateCheckReport } from '../../core/ag1/date-check';
import { formatDateLong } from '../../core/dates';
import type { FinalPlan } from '../../core/types';
import { clear, el } from '../dom';
import type { ToolTab } from '../tools/types';
import { triggerReplan } from './plan-store';

function formatOffset(days: number): string {
  if (days === 0) return 'Same day';
  return days > 0 ? `${String(days)}d after` : `${String(Math.abs(days))}d before`;
}

function buildClashesSection(report: DateCheckReport): HTMLElement {
  const sec = el('section', { className: 'ag1-date-section' });
  sec.append(el('h4', { className: 'ag1-judge-h4', text: 'Holidays & Festivals (±3 days)' }));
  if (report.clashes.length === 0) {
    sec.append(
      el('p', {
        className: 'ag1-blue-ink',
        text: '✓ No major Indian festival or public holiday clashes within ±3 days.',
      }),
    );
    return sec;
  }
  const list = el('ul', { className: 'ag1-date-list' });
  for (const clash of report.clashes) {
    const approx = clash.holiday.approx ? ' (approx.)' : '';
    list.append(
      el('li', {
        className: 'ag1-date-clash',
        text: `${clash.holiday.name}${approx} — ${formatDateLong(clash.holiday.date)} (${formatOffset(clash.offsetDays)})`,
      }),
    );
  }
  sec.append(list);
  return sec;
}

function buildSeasonalSection(report: DateCheckReport): HTMLElement {
  const sec = el('section', { className: 'ag1-date-section' });
  sec.append(el('h4', { className: 'ag1-judge-h4', text: `Season & Demand (${report.city})` }));
  const ul = el('ul', { className: 'ag1-date-list' });
  ul.append(el('li', { text: report.weekdayNote }), el('li', { text: report.demandNote }));
  for (const note of report.seasonalNotes) {
    ul.append(el('li', { text: note }));
  }
  sec.append(ul);
  return sec;
}

function buildBetterDatesSection(plan: FinalPlan, report: DateCheckReport): HTMLElement {
  const sec = el('section', { className: 'ag1-date-section' });
  sec.append(el('h4', { className: 'ag1-judge-h4', text: '3 Better Nearby Dates (±21 days)' }));
  const grid = el('div', { className: 'ag1-audit-grid' });
  for (const opt of report.betterDates) {
    const card = el('article', { className: 'ag1-audit-card' });
    const useBtn = el('button', {
      className: 'btn btn-secondary ag1-use-date-btn',
      text: 'Use this date',
      attrs: { type: 'button' },
    });
    useBtn.addEventListener('click', () => {
      triggerReplan({ ...plan.input, eventDate: opt.date });
    });
    card.append(
      el('h5', {
        className: 'ag1-audit-card-title',
        text: `${formatDateLong(opt.date)} (${opt.weekday})`,
      }),
      el('p', { className: 'ag1-audit-draft', text: opt.reason }),
      useBtn,
    );
    grid.append(card);
  }
  sec.append(grid);
  return sec;
}

function buildCitySelector(initialCity: string, onChange: (city: string) => void): HTMLElement {
  const wrap = el('div', { className: 'ag1-inline-city' });
  const select = el('select', { className: 'ag1-lang-select', id: 'ag1-date-city' });
  for (const city of INDIAN_CITIES) {
    select.append(
      el('option', {
        text: city,
        attrs: { value: city, ...(city === initialCity ? { selected: '' } : {}) },
      }),
    );
  }
  select.addEventListener('change', () => {
    onChange(select.value);
  });
  wrap.append(
    el('label', {
      className: 'field-label',
      text: 'City for monsoon check',
      attrs: { for: 'ag1-date-city' },
    }),
    select,
  );
  return wrap;
}

/**
 * Builds the Date Check Results tab panel.
 * @param plan Completed event plan.
 * @returns Panel element.
 */
export function buildDateCheckPanel(plan: FinalPlan): HTMLElement {
  const panel = el('div', { className: 'ag1-date-panel' });
  let selectedCity = plan.input.city ?? 'Hyderabad';
  const body = el('div', { className: 'ag1-date-body', attrs: { 'aria-live': 'polite' } });

  const render = (): void => {
    clear(body);
    const report = evaluateDateCheck(plan.input, selectedCity);
    const head = el('div', { className: 'ag1-date-head' });
    head.append(
      el('h3', {
        className: 'ag1-judge-title',
        text: `${formatDateLong(report.eventDate)} · ${report.weekdayName}`,
      }),
      el('span', {
        className: `ag1-origin-badge ag1-demand-${report.demandLevel}`,
        text: `${report.demandLevel.toUpperCase()} DEMAND`,
      }),
    );
    body.append(
      head,
      buildClashesSection(report),
      buildSeasonalSection(report),
      buildBetterDatesSection(plan, report),
    );
  };

  if (!plan.input.city) {
    panel.append(
      buildCitySelector(selectedCity, (city) => {
        selectedCity = city;
        render();
      }),
    );
  }
  render();
  panel.append(body);
  return panel;
}

/** Registered Date Check Results tab. */
export const DATE_CHECK_TAB: ToolTab = {
  key: 'date-check',
  label: 'Date check',
  build: buildDateCheckPanel,
};
