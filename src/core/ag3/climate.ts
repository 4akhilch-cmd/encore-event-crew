/**
 * @module core/ag3/climate
 * Pure 10-year historical weather analytics for Encore's "Weather odds" tab:
 * rain probability, heavy-rain risk, median/peak temperatures, per-year strip
 * summaries, Plan B trigger, and cross-tab climate risk hint for Plan B drills.
 */
import type { VenueType } from '../types';

/** Daily rainfall (mm) counted as a rainy day. */
export const RAIN_THRESHOLD_MM = 2.5;
/** Daily rainfall (mm) counted as heavy rain. */
export const HEAVY_RAIN_THRESHOLD_MM = 20;
/** Rain probability (%) at or above which Plan B is flagged. */
export const PLAN_B_RAIN_PCT = 30;
/** Typical high temperature (°C) above which Plan B is flagged. */
export const PLAN_B_HEAT_C = 38;

const HIGH_RAIN_PCT = 45;
const HIGH_HEAVY_RAIN_PCT = 15;
const HIGH_HEAT_C = 40;
const MEDIUM_RAIN_PCT = 20;
const MEDIUM_HEAT_C = 35;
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

/** One historical day returned by `/api/climate`. */
export interface ClimateDay {
  readonly date: string;
  readonly rainMm: number;
  readonly maxC: number;
  readonly minC: number;
}

/** Validated payload returned by `/api/climate`. */
export interface ClimateResponse {
  readonly place: ClimatePlace;
  readonly days: readonly ClimateDay[];
}

/** Per-year summary for the 10-year strip chart and accessible table. */
export interface ClimateYearSummary {
  readonly year: number;
  readonly totalDays: number;
  readonly rainyDays: number;
  readonly heavyRainDays: number;
  readonly maxRainMm: number;
  readonly maxTempC: number;
}

/** Overall weather risk band. */
export type ClimateRiskLevel = 'low' | 'medium' | 'high';

/** Most likely Plan B drill inferred from historical weather. */
export type ClimateDrillHint = 'heavy-rain' | 'power-cut' | 'extra-guests';

/** Computed 10-year climate summary for an event date and city. */
export interface ClimateSummary {
  readonly place: ClimatePlace;
  readonly totalDays: number;
  readonly rainyDays: number;
  readonly heavyRainDays: number;
  readonly rainChancePct: number;
  readonly heavyRainChancePct: number;
  readonly typicalHighC: number;
  readonly typicalLowC: number;
  readonly hottestC: number;
  readonly riskLevel: ClimateRiskLevel;
  readonly needsPlanB: boolean;
  readonly planBLabel: string;
  readonly yearStart: number;
  readonly yearEnd: number;
  readonly years: readonly ClimateYearSummary[];
  readonly mostLikelyDrill: ClimateDrillHint;
}

/** Latest climate summary shared with the Plan B tab in the current session. */
let latestClimateSummary: ClimateSummary | null = null;

function roundOneDecimal(value: number): number {
  return Math.round(value * ROUND_TENTH) / ROUND_TENTH;
}

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? 0;
  const left = sorted[mid - 1] ?? 0;
  const right = sorted[mid] ?? 0;
  return (left + right) / 2;
}

function classifyRisk(
  rainChancePct: number,
  heavyRainChancePct: number,
  typicalHighC: number,
  venue?: VenueType,
): ClimateRiskLevel {
  const outdoor = venue === 'outdoor';
  if (
    rainChancePct >= HIGH_RAIN_PCT ||
    heavyRainChancePct >= HIGH_HEAVY_RAIN_PCT ||
    typicalHighC >= HIGH_HEAT_C ||
    (outdoor && (rainChancePct >= PLAN_B_RAIN_PCT || typicalHighC > PLAN_B_HEAT_C))
  ) {
    return 'high';
  }
  if (rainChancePct >= MEDIUM_RAIN_PCT || typicalHighC >= MEDIUM_HEAT_C) {
    return 'medium';
  }
  return 'low';
}

function buildPlanBLabel(needsPlanB: boolean, venue?: VenueType): string {
  if (!needsPlanB) return 'Weather looks manageable';
  if (venue === 'outdoor') return 'Plan B urgently needed (outdoor venue)';
  return 'Plan B needed';
}

function pickClimateDrill(rainChancePct: number, typicalHighC: number): ClimateDrillHint {
  if (rainChancePct >= PLAN_B_RAIN_PCT) return 'heavy-rain';
  if (typicalHighC > PLAN_B_HEAT_C) return 'power-cut';
  return 'extra-guests';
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
    }));
}

/**
 * Computes 10-year rain odds, temperature stats, Plan B trigger, and per-year
 * chart data from historical daily weather observations.
 *
 * @param response - Validated `/api/climate` response.
 * @param venue - Optional indoor/outdoor venue preference.
 * @returns Deterministic {@link ClimateSummary}.
 */
export function summarizeClimate(response: ClimateResponse, venue?: VenueType): ClimateSummary {
  const totalDays = response.days.length;
  const rainyDays = response.days.filter((d) => d.rainMm >= RAIN_THRESHOLD_MM).length;
  const heavyRainDays = response.days.filter((d) => d.rainMm >= HEAVY_RAIN_THRESHOLD_MM).length;
  const safeTotal = totalDays > 0 ? totalDays : 1;
  const rainChancePct = Math.round((rainyDays / safeTotal) * PERCENT_MULTIPLIER);
  const heavyRainChancePct = Math.round((heavyRainDays / safeTotal) * PERCENT_MULTIPLIER);
  const typicalHighC = roundOneDecimal(median(response.days.map((d) => d.maxC)));
  const typicalLowC = roundOneDecimal(median(response.days.map((d) => d.minC)));
  const hottestC =
    totalDays > 0 ? roundOneDecimal(Math.max(...response.days.map((d) => d.maxC))) : 0;
  const needsPlanB = rainChancePct >= PLAN_B_RAIN_PCT || typicalHighC > PLAN_B_HEAT_C;
  const years = groupByYear(response.days);
  return {
    place: response.place,
    totalDays,
    rainyDays,
    heavyRainDays,
    rainChancePct,
    heavyRainChancePct,
    typicalHighC,
    typicalLowC,
    hottestC,
    riskLevel: classifyRisk(rainChancePct, heavyRainChancePct, typicalHighC, venue),
    needsPlanB,
    planBLabel: buildPlanBLabel(needsPlanB, venue),
    yearStart: years[0]?.year ?? 0,
    yearEnd: years[years.length - 1]?.year ?? 0,
    years,
    mostLikelyDrill: pickClimateDrill(rainChancePct, typicalHighC),
  };
}

/**
 * Records the latest fetched climate summary so the Plan B tab can auto-highlight
 * the most likely drill for the user's date and city.
 *
 * @param summary - Latest computed summary or `null` to clear.
 */
export function recordLatestClimateSummary(summary: ClimateSummary | null): void {
  latestClimateSummary = summary;
}

/**
 * Returns the most likely Plan B drill id for an event date, using the latest
 * real climate summary when available and a seasonal Indian fallback otherwise.
 *
 * @param eventDate - Event ISO date (`YYYY-MM-DD`).
 * @param summary - Optional explicit summary override (defaults to latest recorded).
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
