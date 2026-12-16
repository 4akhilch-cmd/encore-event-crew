/**
 * @module ui/ag3/tab-weather
 * F5 / R1 — "Weather odds" Results tab: 10-year Open-Meteo history or 16-day
 * live forecast, sunset & golden-hour photos, Indian CPCB AQI badge & advice,
 * guest comfort line, rain strip chart (or 10-year temperature band chart when
 * rain odds are 0%), accessible table, and Plan B stamp.
 */
import { estimateSeasonalWeather } from '../../core/ag1/season-estimate';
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
import { buildCityForm, buildExternalLink, buildMelaTabHeader, resolvePlanCity } from './shared';

const PERCENT_SCALE = 100;
const MIN_BAR_PCT = 8;
const CLIMATE_TIMEOUT_MS = 6_000;

function formatShortDayMonth(iso: string): string {
  if (!isIsoDate(iso)) return iso;
  const parts = formatDateLong(iso).split(', ')[1]?.split(' ') ?? [];
  return parts.length >= 2 ? `${parts[0] ?? ''} ${parts[1] ?? ''}` : iso;
}

function buildSeasonalCard(opts: {
  readonly city: string;
  readonly eventDate: string;
  readonly statusNote: string;
  readonly onRetry?: () => void;
}): HTMLElement {
  const est = estimateSeasonalWeather(opts.city, opts.eventDate);
  const card = el('article', {
    className: 'ag3-card ag1-seasonal-card',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });
  const head = el('div', { className: 'ag3-weather-head' });
  head.append(
    el('span', { className: 'ag3-badge mono', text: 'Seasonal estimate' }),
    el('h3', { className: 'ag3-headline', text: est.line }),
    el('p', { className: 'ag3-muted', text: opts.statusNote }),
  );
  card.append(head);
  if (opts.onRetry) {
    const retry = el('button', {
      className: 'btn btn-secondary btn-compact',
      text: 'Retry',
      attrs: { type: 'button' },
    });
    retry.addEventListener('click', opts.onRetry);
    card.append(retry);
  }
  return card;
}

function buildTempChips(summary: ClimateSummary): HTMLElement {
  const list = el('dl', {
    className: 'ag3-chip-grid',
    attrs: { 'aria-label': 'Historical temperature and rain metrics' },
  });
  const items: readonly [string, string][] = [
    ['Typical high', `${String(summary.typicalHighC)}°C`],
    ['Typical low', `${String(summary.typicalLowC)}°C`],
    ['Feels like', `${String(summary.typicalFeelsLikeC)}°C`],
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

function aqiBandClass(aqi: number): string {
  if (aqi <= 50) return 'ag3-aqi-good';
  if (aqi <= 100) return 'ag3-aqi-satisfactory';
  if (aqi <= 200) return 'ag3-aqi-moderate';
  if (aqi <= 300) return 'ag3-aqi-poor';
  if (aqi <= 400) return 'ag3-aqi-very-poor';
  return 'ag3-aqi-severe';
}

function buildInsightsBanner(summary: ClimateSummary): HTMLElement {
  const wrap = el('div', { className: 'ag3-weather-callouts' });
  if (summary.sun) {
    wrap.append(
      el('p', {
        className: 'ag3-callout ag3-callout-golden mono',
        text: `Sunset ${summary.sun.sunsetLabel} · Golden-hour photos ${summary.sun.goldenWindowLabel} (Sunrise ${summary.sun.sunriseLabel})`,
      }),
    );
  }
  wrap.append(
    el('p', { className: 'ag3-callout', text: `Guest comfort: ${summary.comfortAdvice}` }),
  );
  if (summary.aqi) {
    const aqiBox = el('div', {
      className: summary.aqi.indianAqi > 200 ? 'ag3-callout ag3-callout-alert' : 'ag3-callout',
    });
    aqiBox.append(
      el('span', {
        className: `ag3-aqi-pill ${aqiBandClass(summary.aqi.indianAqi)} mono`,
        text: `Indian AQI ${String(summary.aqi.indianAqi)} · ${summary.aqi.band} (PM2.5 ${String(summary.aqi.avgPm25)} µg/m³)`,
      }),
      el('p', { className: 'ag3-msg-text', text: summary.aqi.advice }),
    );
    wrap.append(aqiBox);
  }
  return wrap;
}

function buildTempBandChart(summary: ClimateSummary): HTMLElement {
  const strip = el('div', {
    className: 'ag3-strip-chart ag3-temp-band-chart',
    attrs: { role: 'img', 'aria-label': '10-year temperature min-max band by year' },
  });
  const allTemps = summary.years.flatMap((y) => [y.minTempC, y.maxTempC]);
  const lo = Math.min(...allTemps, 0);
  const span = Math.max(1, Math.max(...allTemps, 40) - lo);
  for (const yr of summary.years) {
    const col = el('div', { className: 'ag3-strip-col' });
    const hPct = Math.max(
      MIN_BAR_PCT,
      Math.round(((yr.maxTempC - yr.minTempC) / span) * PERCENT_SCALE),
    );
    const bPct = Math.max(0, Math.round(((yr.minTempC - lo) / span) * (PERCENT_SCALE - hPct)));
    const track = el('div', { className: 'ag3-band-track' });
    const bar = el('div', { className: 'ag3-band-bar' });
    setCssVar(bar, '--bar-h', `${String(hPct)}%`);
    setCssVar(bar, '--bar-bottom', `${String(bPct)}%`);
    track.append(bar);
    col.append(
      el('span', {
        className: 'ag3-strip-count mono',
        text: `${String(Math.round(yr.maxTempC))}°`,
      }),
      track,
      el('span', { className: 'ag3-strip-year mono', text: String(yr.year).slice(-2) }),
    );
    strip.append(col);
  }
  return strip;
}

function buildStripChart(summary: ClimateSummary): HTMLElement {
  const section = el('section', { className: 'ag3-chart-wrap' });
  const isDryBand = summary.rainChancePct === 0 && summary.years.length > 0;
  section.append(
    el('h4', {
      className: 'ag3-subhead',
      text: isDryBand
        ? '10-year temperature band (min–max °C, 0% rain)'
        : 'Rainy days per year (±3 day window)',
    }),
  );
  if (isDryBand) {
    section.append(buildTempBandChart(summary), buildAccessibleTable(summary));
    return section;
  }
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
  for (const col of ['Year', 'Rainy days', 'Max rain (mm)', 'Low / High (°C)']) {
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
      el('td', { className: 'mono', text: `${String(yr.minTempC)}° / ${String(yr.maxTempC)}°` }),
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
  const modeTag = summary.isForecast ? 'Live forecast' : 'Historical 2016-2025';
  const subText = summary.isForecast
    ? `Live Open-Meteo forecast for ${placeLabel} (${String(summary.totalDays)} days around event).`
    : `Based on ${String(summary.totalDays)} real days from ${String(summary.yearStart)}–${String(summary.yearEnd)} (${placeLabel}).`;
  head.append(
    el('span', { className: 'ag3-badge mono', text: modeTag }),
    el('h3', {
      className: 'ag3-headline',
      text: `${String(summary.rainChancePct)}% chance of rain in ${summary.place.name} around ${formatShortDayMonth(plan.input.eventDate)}`,
    }),
    el('p', { className: 'ag3-muted', text: subText }),
  );
  if (summary.needsPlanB) {
    head.append(el('span', { className: 'ag3-stamp', text: summary.planBLabel }));
  }
  const credit = el('p', { className: 'ag3-credit' });
  credit.append(
    document.createTextNode('Weather & air quality data: '),
    buildExternalLink('Open-Meteo.com (CC BY 4.0)', 'https://open-meteo.com/', 'ag3-link'),
  );
  card.append(
    head,
    buildInsightsBanner(summary),
    buildTempChips(summary),
    buildStripChart(summary),
    credit,
  );
  host.append(card);
}

async function fetchClimate(city: string, date: string): Promise<ClimateResponse> {
  const url = `/api/climate?city=${encodeURIComponent(city)}&date=${encodeURIComponent(date)}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => {
        controller.abort();
      }, CLIMATE_TIMEOUT_MS)
    : null;
  try {
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    const body = (await res.json()) as Partial<ClimateResponse> & { readonly error?: string };
    if (!res.ok || !body.place || !Array.isArray(body.days)) {
      throw new Error(body.error ?? 'Could not load historical weather.');
    }
    return {
      place: body.place,
      days: body.days,
      ...(body.isForecast !== undefined ? { isForecast: body.isForecast } : {}),
      ...(body.airQuality ? { airQuality: body.airQuality } : {}),
    };
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

function loadWeatherInto(options: {
  readonly body: HTMLElement;
  readonly plan: FinalPlan;
  readonly city: string;
  readonly isCurrent: () => boolean;
  readonly retry: () => void;
}): void {
  clear(options.body);
  options.body.append(
    buildSeasonalCard({
      city: options.city,
      eventDate: options.plan.input.eventDate,
      statusNote: 'Loading Historical 2016-2025 Open-Meteo data…',
    }),
  );
  void fetchClimate(options.city, options.plan.input.eventDate)
    .then((response) => {
      if (!options.isCurrent()) return;
      const summary = summarizeClimate(
        response,
        options.plan.input.venue,
        options.plan.input.eventDate,
      );
      recordLatestClimateSummary(summary, options.plan);
      renderSummary(options.body, summary, options.plan);
    })
    .catch(() => {
      if (!options.isCurrent()) return;
      clear(options.body);
      options.body.append(
        buildSeasonalCard({
          city: options.city,
          eventDate: options.plan.input.eventDate,
          statusNote: 'based on seasonal patterns (historical service unavailable right now).',
          onRetry: options.retry,
        }),
      );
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
    buildMelaTabHeader({
      title: 'Weather & air odds',
      subtitle: '10 years of real Open-Meteo rainfall, golden hour & Indian CPCB AQI',
      icon: 'cloud-rain',
      accent: 'peacock',
    }),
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
