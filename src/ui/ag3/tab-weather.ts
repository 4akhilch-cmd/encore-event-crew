/**
 * @module ui/ag3/tab-weather
 * F5 — "Weather odds" Results tab: fetches 10 years of real Open-Meteo daily
 * weather around the event date (±3 days) and renders rain odds, a 10-year
 * strip chart, accessible table alternative, temperature chips, and Plan B stamp.
 */
import {
  recordLatestClimateSummary,
  summarizeClimate,
  type ClimateResponse,
  type ClimateSummary,
} from '../../core/ag3/climate';
import { formatDateLong, isIsoDate } from '../../core/dates';
import type { FinalPlan } from '../../core/types';
import { clear, el, setCssVar } from '../dom';
import type { ToolTab } from '../tools/types';
import { buildCityForm, buildExternalLink, resolvePlanCity } from './shared';

const PERCENT_SCALE = 100;
const MIN_BAR_PCT = 8;

function formatShortDayMonth(iso: string): string {
  if (!isIsoDate(iso)) return iso;
  const parts = formatDateLong(iso).split(', ')[1]?.split(' ') ?? [];
  return parts.length >= 2 ? `${parts[0] ?? ''} ${parts[1] ?? ''}` : iso;
}

function buildSkeleton(): HTMLElement {
  const box = el('div', {
    className: 'ag3-skeleton',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  box.append(
    el('p', { className: 'ag3-muted', text: 'Checking 10 years of real rainfall & temperature…' }),
    el('div', { className: 'ag3-skeleton-bar', attrs: { 'aria-hidden': 'true' } }),
    el('div', {
      className: 'ag3-skeleton-bar ag3-skeleton-short',
      attrs: { 'aria-hidden': 'true' },
    }),
  );
  return box;
}

function buildErrorState(message: string, onRetry: () => void): HTMLElement {
  const box = el('div', { className: 'ag3-card ag3-error-card', attrs: { role: 'alert' } });
  const offline =
    typeof navigator !== 'undefined' && !navigator.onLine
      ? ' You appear to be offline — reconnect to load 10-year weather history.'
      : '';
  box.append(el('p', { text: `${message}${offline}` }));
  const retry = el('button', {
    className: 'btn btn-secondary btn-compact',
    text: 'Retry',
    attrs: { type: 'button' },
  });
  retry.addEventListener('click', onRetry);
  box.append(retry);
  return box;
}

function buildTempChips(summary: ClimateSummary): HTMLElement {
  const list = el('dl', {
    className: 'ag3-chip-grid',
    attrs: { 'aria-label': 'Historical temperature and rain metrics' },
  });
  const items: readonly [string, string][] = [
    ['Typical high', `${String(summary.typicalHighC)}°C`],
    ['Typical low', `${String(summary.typicalLowC)}°C`],
    ['Hottest day', `${String(summary.hottestC)}°C`],
    ['Heavy rain (20+ mm)', `${String(summary.heavyRainChancePct)}%`],
    ['Risk level', summary.riskLevel.toUpperCase()],
  ];
  for (const [label, value] of items) {
    const chip = el('div', { className: 'ag3-chip' });
    chip.append(
      el('dt', { className: 'ag3-chip-label', text: label }),
      el('dd', { className: 'ag3-chip-val mono', text: value }),
    );
    list.append(chip);
  }
  return list;
}

function buildStripChart(summary: ClimateSummary): HTMLElement {
  const section = el('section', { className: 'ag3-chart-wrap' });
  section.append(
    el('h4', { className: 'ag3-subhead', text: 'Rainy days per year (±3 day window)' }),
  );
  const strip = el('div', {
    className: 'ag3-strip-chart',
    attrs: { role: 'img', 'aria-label': '10-year rainy day count by year' },
  });
  const maxDays = Math.max(1, ...summary.years.map((y) => y.totalDays));
  for (const yr of summary.years) {
    const col = el('div', { className: 'ag3-strip-col' });
    const pct =
      yr.rainyDays === 0
        ? MIN_BAR_PCT
        : Math.max(MIN_BAR_PCT, Math.round((yr.rainyDays / maxDays) * PERCENT_SCALE));
    const bar = el('div', {
      className: yr.rainyDays > 0 ? 'ag3-strip-bar ag3-strip-rain' : 'ag3-strip-bar',
    });
    setCssVar(bar, '--bar-h', `${String(pct)}%`);
    col.append(
      el('span', { className: 'ag3-strip-count mono', text: String(yr.rainyDays) }),
      bar,
      el('span', { className: 'ag3-strip-year mono', text: String(yr.year).slice(-2) }),
    );
    strip.append(col);
  }
  section.append(strip, buildAccessibleTable(summary));
  return section;
}

function buildAccessibleTable(summary: ClimateSummary): HTMLElement {
  const details = el('details', { className: 'ag3-details' });
  details.append(el('summary', { text: 'View year-by-year weather table' }));
  const table = el('table', { className: 'ag3-table' });
  const thead = el('thead');
  const hr = el('tr');
  for (const col of ['Year', 'Rainy days', 'Max rain (mm)', 'Peak temp (°C)']) {
    hr.append(el('th', { text: col, attrs: { scope: 'col' } }));
  }
  thead.append(hr);
  const tbody = el('tbody');
  for (const yr of summary.years) {
    const tr = el('tr');
    tr.append(
      el('td', { className: 'mono', text: String(yr.year) }),
      el('td', { className: 'mono', text: `${String(yr.rainyDays)} / ${String(yr.totalDays)}` }),
      el('td', { className: 'mono', text: String(yr.maxRainMm) }),
      el('td', { className: 'mono', text: String(yr.maxTempC) }),
    );
    tbody.append(tr);
  }
  table.append(thead, tbody);
  details.append(table);
  return details;
}

function renderSummary(host: HTMLElement, summary: ClimateSummary, plan: FinalPlan): void {
  clear(host);
  const card = el('article', { className: 'ag3-card' });
  const placeLabel = summary.place.admin1
    ? `${summary.place.name}, ${summary.place.admin1}`
    : summary.place.name;
  const head = el('div', { className: 'ag3-weather-head' });
  head.append(
    el('h3', {
      className: 'ag3-headline',
      text: `${String(summary.rainChancePct)}% chance of rain in ${summary.place.name} around ${formatShortDayMonth(plan.input.eventDate)}`,
    }),
    el('p', {
      className: 'ag3-muted',
      text: `Based on ${String(summary.totalDays)} real days from ${String(summary.yearStart)}–${String(summary.yearEnd)} (${placeLabel}).`,
    }),
  );
  if (summary.needsPlanB) {
    head.append(el('span', { className: 'ag3-stamp', text: summary.planBLabel }));
  }
  const credit = el('p', { className: 'ag3-credit' });
  credit.append(
    document.createTextNode('Weather data: '),
    buildExternalLink('Open-Meteo.com (CC BY 4.0)', 'https://open-meteo.com/', 'ag3-link'),
  );
  card.append(head, buildTempChips(summary), buildStripChart(summary), credit);
  host.append(card);
}

async function fetchClimate(city: string, date: string): Promise<ClimateResponse> {
  const url = `/api/climate?city=${encodeURIComponent(city)}&date=${encodeURIComponent(date)}`;
  const res = await fetch(url);
  const body = (await res.json()) as Partial<ClimateResponse> & { readonly error?: string };
  if (!res.ok || !body.place || !Array.isArray(body.days)) {
    throw new Error(body.error ?? 'Could not load historical weather.');
  }
  return { place: body.place, days: body.days };
}

function loadWeatherInto(options: {
  readonly body: HTMLElement;
  readonly plan: FinalPlan;
  readonly city: string;
  readonly isCurrent: () => boolean;
  readonly retry: () => void;
}): void {
  clear(options.body);
  options.body.append(buildSkeleton());
  void fetchClimate(options.city, options.plan.input.eventDate)
    .then((response) => {
      if (!options.isCurrent()) return;
      const summary = summarizeClimate(response, options.plan.input.venue);
      recordLatestClimateSummary(summary);
      renderSummary(options.body, summary, options.plan);
    })
    .catch((error: unknown) => {
      if (!options.isCurrent()) return;
      const msg = error instanceof Error ? error.message : 'Unable to fetch historical weather.';
      clear(options.body);
      options.body.append(buildErrorState(msg, options.retry));
    });
}

/**
 * Builds the "Weather odds" Results tab panel.
 *
 * @param plan - Finished event plan.
 * @returns Panel container element.
 */
export function buildWeatherPanel(plan: FinalPlan): HTMLElement {
  const wrap = el('div', { className: 'ag3-panel ag3-weather-panel' });
  const body = el('div', {
    className: 'ag3-weather-body',
    attrs: { 'aria-live': 'polite' },
  });
  let activeCity = resolvePlanCity(plan);
  const load = (city: string): void => {
    activeCity = city;
    loadWeatherInto({
      body,
      plan,
      city,
      isCurrent: () => city === activeCity,
      retry: () => {
        load(activeCity);
      },
    });
  };
  wrap.append(
    buildCityForm({
      id: 'ag3-weather-city',
      initialCity: activeCity,
      buttonLabel: 'Check weather',
      onSubmit: load,
    }),
    body,
  );
  load(activeCity);
  return wrap;
}

/** Tool tab descriptor for F5 ("Weather odds"). */
export const WEATHER_TOOL_TAB: ToolTab = {
  key: 'weather',
  label: 'Weather odds',
  build: buildWeatherPanel,
};
