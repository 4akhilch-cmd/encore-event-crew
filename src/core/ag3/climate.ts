/**
 * @module core/ag3/climate
 * Pure 10-year historical weather & live forecast analytics for Encore's
 * "Weather odds" tab: rain odds, temperature bands, Indian CPCB AQI bands,
 * feels-like guest comfort, sunset/golden-hour, Plan B triggers, and a cached
 * summary accessor for the cockpit.
 */
import type { FinalPlan, VenueType } from '../types';
import { computeSunTimes, type SunTimes } from './sun';

/** Daily rainfall (mm) counted as a rainy day. */
export const RAIN_THRESHOLD_MM = 2.5;
/** Daily rainfall (mm) counted as heavy rain. */
export const HEAVY_RAIN_THRESHOLD_MM = 20;
/** Rain probability (%) at or above which Plan B is flagged. */
export const PLAN_B_RAIN_PCT = 30;
/** Typical high temperature (°C) above which Plan B is flagged. */
export const PLAN_B_HEAT_C = 38;
/** Indian AQI value above which Plan B is flagged (Poor / Very Poor / Severe). */
export const PLAN_B_AQI = 200;

const HIGH_RAIN_PCT = 45;
const HIGH_HEAVY_RAIN_PCT = 15;
const HIGH_HEAT_C = 40;
const MEDIUM_RAIN_PCT = 20;
const MEDIUM_HEAT_C = 35;
const HOT_COMFORT_C = 38;
const WARM_COMFORT_C = 32;
const CHILLY_COMFORT_C = 16;
const PERCENT_MULTIPLIER = 100;
const ROUND_TENTH = 10;
const MONSOON_START_MONTH = 6;
const MONSOON_END_MONTH = 9;
const SUMMER_START_MONTH = 4;
const SUMMER_END_MONTH = 5;

/** Geocoded location returned by `/api/climate`. */
export interface ClimatePlace {
  readonly name: string;
  readonly admin1: string;
  readonly lat: number;
  readonly lon: number;
}

/** One daily weather observation returned by `/api/climate`. */
export interface ClimateDay {
  readonly date: string;
  readonly rainMm: number;
  readonly maxC: number;
  readonly minC: number;
  readonly feelsLikeC?: number;
}

/** Optional historical/forecast air-quality sample returned by `/api/climate`. */
export interface ClimateAirQualityRaw {
  readonly avgPm25: number;
  readonly maxPm25: number;
  readonly avgUsAqi: number;
  readonly sampleYear: number;
}

/** Validated payload returned by `/api/climate`. */
export interface ClimateResponse {
  readonly place: ClimatePlace;
  readonly days: readonly ClimateDay[];
  readonly isForecast?: boolean;
  readonly airQuality?: ClimateAirQualityRaw;
}

/** Per-year summary for the 10-year strip / temperature band chart and table. */
export interface ClimateYearSummary {
  readonly year: number;
  readonly totalDays: number;
  readonly rainyDays: number;
  readonly heavyRainDays: number;
  readonly maxRainMm: number;
  readonly maxTempC: number;
  readonly minTempC: number;
}

/** Overall weather risk band. */
export type ClimateRiskLevel = 'low' | 'medium' | 'high';

/** Most likely Plan B drill inferred from historical weather. */
export type ClimateDrillHint = 'heavy-rain' | 'power-cut' | 'extra-guests';

/** Indian CPCB AQI band label. */
export type IndianAqiBand = 'Good' | 'Satisfactory' | 'Moderate' | 'Poor' | 'Very Poor' | 'Severe';

/** Interpreted Indian AQI summary with venue advice. */
export interface AirQualitySummary {
  readonly indianAqi: number;
  readonly avgPm25: number;
  readonly band: IndianAqiBand;
  readonly sampleYear: number;
  readonly advice: string;
}

/** Computed climate summary for an event date and city. */
export interface ClimateSummary {
  readonly place: ClimatePlace;
  readonly isForecast: boolean;
  readonly totalDays: number;
  readonly rainyDays: number;
  readonly heavyRainDays: number;
  readonly rainChancePct: number;
  readonly heavyRainChancePct: number;
  readonly typicalHighC: number;
  readonly typicalLowC: number;
  readonly typicalFeelsLikeC: number;
  readonly comfortAdvice: string;
  readonly hottestC: number;
  readonly riskLevel: ClimateRiskLevel;
  readonly needsPlanB: boolean;
  readonly planBLabel: string;
  readonly yearStart: number;
  readonly yearEnd: number;
  readonly years: readonly ClimateYearSummary[];
  readonly sun: SunTimes | null;
  readonly aqi: AirQualitySummary | null;
  readonly mostLikelyDrill: ClimateDrillHint;
}

interface AqiBreakpoint {
  readonly cLo: number;
  readonly cHi: number;
  readonly iLo: number;
  readonly iHi: number;
  readonly band: IndianAqiBand;
}

const CPCB_PM25_BREAKPOINTS: readonly AqiBreakpoint[] = [
  { cLo: 0, cHi: 30, iLo: 0, iHi: 50, band: 'Good' },
  { cLo: 30, cHi: 60, iLo: 51, iHi: 100, band: 'Satisfactory' },
  { cLo: 60, cHi: 90, iLo: 101, iHi: 200, band: 'Moderate' },
  { cLo: 90, cHi: 120, iLo: 201, iHi: 300, band: 'Poor' },
  { cLo: 120, cHi: 250, iLo: 301, iHi: 400, band: 'Very Poor' },
];

let latestClimateSummary: ClimateSummary | null = null;
const summaryByPlanKey = new Map<string, ClimateSummary>();

function roundOneDecimal(value: number): number {
  return Math.round(value * ROUND_TENTH) / ROUND_TENTH;
}

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return Number(sorted[mid]);
  return (Number(sorted[mid - 1]) + Number(sorted[mid])) / 2;
}

/**
 * Classifies PM2.5 (µg/m³) into an Indian CPCB AQI score, band, and guest advice.
 *
 * @param raw - Raw air-quality sample from `/api/climate`.
 * @param cityName - Display city name for advice copy.
 * @returns Interpreted {@link AirQualitySummary}.
 */
export function classifyIndianAqi(raw: ClimateAirQualityRaw, cityName: string): AirQualitySummary {
  const pm = Math.max(0, raw.avgPm25);
  const bp = CPCB_PM25_BREAKPOINTS.find((b) => pm <= b.cHi);
  const indianAqi = bp
    ? Math.round(((bp.iHi - bp.iLo) / (bp.cHi - bp.cLo)) * (pm - bp.cLo) + bp.iLo)
    : Math.min(500, Math.round(401 + (pm - 250) * 0.5));
  const band: IndianAqiBand = bp ? bp.band : 'Severe';
  const advice =
    indianAqi > 300
      ? `${band} air in ${cityName} (${String(raw.sampleYear)}): plan indoor, add HEPA air purifiers, keep masks at the gate.`
      : indianAqi > PLAN_B_AQI
        ? `${band} air in ${cityName} (${String(raw.sampleYear)}): prefer an indoor hall or keep purifiers near senior seating.`
        : `${band} air quality in ${cityName} (${String(raw.sampleYear)}) — outdoor seating is fine.`;
  return { indianAqi, avgPm25: roundOneDecimal(pm), band, sampleYear: raw.sampleYear, advice };
}

function buildComfortAdvice(feelsLikeC: number, lowC: number): string {
  if (feelsLikeC >= HOT_COMFORT_C) {
    return 'Very hot — shaded tents, misting fans, and chilled water stations essential.';
  }
  if (feelsLikeC >= WARM_COMFORT_C) {
    return 'Warm — standing fans, air coolers, and shaded seating recommended.';
  }
  if (lowC <= CHILLY_COMFORT_C && feelsLikeC > 0) {
    return 'Cool evening — patio heaters and warm drinks/shawls recommended.';
  }
  return 'Comfortable temperatures for outdoor and indoor guests.';
}

function classifyRisk(options: {
  readonly rainChancePct: number;
  readonly heavyRainChancePct: number;
  readonly typicalHighC: number;
  readonly indianAqi: number;
  readonly venue?: VenueType;
}): ClimateRiskLevel {
  const outdoor = options.venue === 'outdoor';
  if (
    options.rainChancePct >= HIGH_RAIN_PCT ||
    options.heavyRainChancePct >= HIGH_HEAVY_RAIN_PCT ||
    options.typicalHighC >= HIGH_HEAT_C ||
    options.indianAqi > 300 ||
    (outdoor &&
      (options.rainChancePct >= PLAN_B_RAIN_PCT ||
        options.typicalHighC > PLAN_B_HEAT_C ||
        options.indianAqi > PLAN_B_AQI))
  ) {
    return 'high';
  }
  if (
    options.rainChancePct >= MEDIUM_RAIN_PCT ||
    options.typicalHighC >= MEDIUM_HEAT_C ||
    options.indianAqi > 100
  ) {
    return 'medium';
  }
  return 'low';
}

function buildPlanBLabel(needsPlanB: boolean, venue?: VenueType): string {
  if (!needsPlanB) return 'Weather looks manageable';
  return venue === 'outdoor' ? 'Plan B urgently needed (outdoor venue)' : 'Plan B needed';
}

function groupByYear(days: readonly ClimateDay[]): readonly ClimateYearSummary[] {
  const byYear = new Map<number, ClimateDay[]>();
  for (const day of days) {
    const year = Number(day.date.slice(0, 4));
    if (!Number.isFinite(year)) continue;
    const list = byYear.get(year) ?? [];
    list.push(day);
    byYear.set(year, list);
  }
  return [...byYear.entries()]
    .sort(([a], [b]) => a - b)
    .map(([year, list]) => ({
      year,
      totalDays: list.length,
      rainyDays: list.filter((d) => d.rainMm >= RAIN_THRESHOLD_MM).length,
      heavyRainDays: list.filter((d) => d.rainMm >= HEAVY_RAIN_THRESHOLD_MM).length,
      maxRainMm: roundOneDecimal(Math.max(...list.map((d) => d.rainMm))),
      maxTempC: roundOneDecimal(Math.max(...list.map((d) => d.maxC))),
      minTempC: roundOneDecimal(Math.min(...list.map((d) => d.minC))),
    }));
}

function computeBasicStats(days: readonly ClimateDay[]): {
  readonly totalDays: number;
  readonly rainyDays: number;
  readonly heavyRainDays: number;
  readonly rainChancePct: number;
  readonly heavyRainChancePct: number;
  readonly typicalHighC: number;
  readonly typicalLowC: number;
  readonly typicalFeelsLikeC: number;
  readonly hottestC: number;
} {
  const totalDays = days.length;
  const rainyDays = days.filter((d) => d.rainMm >= RAIN_THRESHOLD_MM).length;
  const heavyRainDays = days.filter((d) => d.rainMm >= HEAVY_RAIN_THRESHOLD_MM).length;
  const safeTotal = totalDays > 0 ? totalDays : 1;
  return {
    totalDays,
    rainyDays,
    heavyRainDays,
    rainChancePct: Math.round((rainyDays / safeTotal) * PERCENT_MULTIPLIER),
    heavyRainChancePct: Math.round((heavyRainDays / safeTotal) * PERCENT_MULTIPLIER),
    typicalHighC: roundOneDecimal(median(days.map((d) => d.maxC))),
    typicalLowC: roundOneDecimal(median(days.map((d) => d.minC))),
    typicalFeelsLikeC: roundOneDecimal(median(days.map((d) => d.feelsLikeC ?? d.maxC))),
    hottestC: totalDays > 0 ? roundOneDecimal(Math.max(...days.map((d) => d.maxC))) : 0,
  };
}

function pickMostLikelyDrill(rainPct: number, highC: number, aqiVal: number): ClimateDrillHint {
  if (rainPct >= PLAN_B_RAIN_PCT) return 'heavy-rain';
  if (highC > PLAN_B_HEAT_C || aqiVal > PLAN_B_AQI) return 'power-cut';
  return 'extra-guests';
}

/**
 * Computes rain odds, temperature bands, Indian AQI, guest comfort, sunset,
 * and Plan B triggers from `/api/climate` observations.
 *
 * @param response - Validated `/api/climate` response.
 * @param venue - Optional indoor/outdoor venue preference.
 * @param eventDate - Optional event ISO date for solar sunset calculation.
 * @returns Deterministic {@link ClimateSummary}.
 */
export function summarizeClimate(
  response: ClimateResponse,
  venue?: VenueType,
  eventDate?: string,
): ClimateSummary {
  const stats = computeBasicStats(response.days);
  const aqi = response.airQuality
    ? classifyIndianAqi(response.airQuality, response.place.name)
    : null;
  const aqiVal = aqi?.indianAqi ?? 0;
  const needsPlanB =
    stats.rainChancePct >= PLAN_B_RAIN_PCT ||
    stats.typicalHighC > PLAN_B_HEAT_C ||
    stats.typicalFeelsLikeC >= HIGH_HEAT_C ||
    aqiVal > PLAN_B_AQI;
  const years = groupByYear(response.days);
  const sunDate = eventDate ?? response.days[0]?.date ?? '';
  return {
    place: response.place,
    isForecast: Boolean(response.isForecast),
    ...stats,
    comfortAdvice: buildComfortAdvice(stats.typicalFeelsLikeC, stats.typicalLowC),
    riskLevel: classifyRisk({
      rainChancePct: stats.rainChancePct,
      heavyRainChancePct: stats.heavyRainChancePct,
      typicalHighC: stats.typicalHighC,
      indianAqi: aqiVal,
      ...(venue ? { venue } : {}),
    }),
    needsPlanB,
    planBLabel: buildPlanBLabel(needsPlanB, venue),
    yearStart: years[0]?.year ?? 0,
    yearEnd: years[years.length - 1]?.year ?? 0,
    years,
    sun: computeSunTimes(response.place.lat, response.place.lon, sunDate),
    aqi,
    mostLikelyDrill: pickMostLikelyDrill(stats.rainChancePct, stats.typicalHighC, aqiVal),
  };
}

function planClimateKey(plan: FinalPlan): string {
  const city = (plan.input.city?.trim() ?? 'hyderabad').toLowerCase();
  return `${city}|${plan.input.eventDate}`;
}

/**
 * Records the latest fetched climate summary for both Plan B drills and AG2's cockpit.
 *
 * @param summary - Latest computed summary or `null` to clear.
 * @param plan - Optional plan to index in the cockpit summary cache.
 */
export function recordLatestClimateSummary(summary: ClimateSummary | null, plan?: FinalPlan): void {
  latestClimateSummary = summary;
  if (plan && summary) summaryByPlanKey.set(planClimateKey(plan), summary);
  if (!summary) summaryByPlanKey.clear();
}

/**
 * Returns the cached weather summary for `plan` if already fetched, or `null`
 * (exported for AG2's event cockpit).
 *
 * @param plan - Finished event plan.
 * @returns Cached {@link ClimateSummary} or `null`.
 */
export function getWeatherSummary(plan: FinalPlan): ClimateSummary | null {
  return summaryByPlanKey.get(planClimateKey(plan)) ?? null;
}

/**
 * Returns the most likely Plan B drill id for an event date, using the latest
 * real climate summary when available and a seasonal Indian fallback otherwise.
 *
 * @param eventDate - Event ISO date (`YYYY-MM-DD`).
 * @param summary - Optional explicit summary override.
 * @returns Recommended drill identifier.
 */
export function getMostLikelyClimateRisk(
  eventDate: string,
  summary: ClimateSummary | null = latestClimateSummary,
): ClimateDrillHint {
  if (summary) return summary.mostLikelyDrill;
  const month = Number(eventDate.slice(5, 7));
  if (month >= MONSOON_START_MONTH && month <= MONSOON_END_MONTH) return 'heavy-rain';
  if (month >= SUMMER_START_MONTH && month <= SUMMER_END_MONTH) return 'power-cut';
  return 'extra-guests';
}
