/**
 * @module core/ag3/sun
 * R1 — Pure NOAA solar position calculator for sunrise, sunset, and
 * golden-hour photo window (no network dependency).
 */
import { isIsoDate } from '../dates';
import { formatClockMin } from './run-sheet';

/** Computed solar timings for an event date and location (local minutes from midnight). */
export interface SunTimes {
  readonly sunriseMin: number;
  readonly sunsetMin: number;
  readonly goldenStartMin: number;
  readonly goldenEndMin: number;
  readonly sunriseLabel: string;
  readonly sunsetLabel: string;
  readonly goldenWindowLabel: string;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const SOLAR_ZENITH_DEG = 90.833;
const IST_OFFSET_HOURS = 5.5;
const DAYS_IN_YEAR = 365;
const MINUTES_PER_HOUR = 60;
const HALF_DAY_MIN = 720;
const FOUR_MIN_PER_DEG = 4;
const GOLDEN_BEFORE_START_MIN = 37;
const GOLDEN_BEFORE_END_MIN = 7;

function dayOfYear(isoDate: string): number {
  const year = Number(isoDate.slice(0, 4));
  const start = Date.UTC(year, 0, 1);
  const current = Date.parse(`${isoDate}T00:00:00.000Z`);
  return Math.floor((current - start) / 86_400_000) + 1;
}

function solarAngles(doy: number): { readonly eqTime: number; readonly decl: number } {
  const g = ((2 * Math.PI) / DAYS_IN_YEAR) * (doy - 1);
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(g) -
      0.032077 * Math.sin(g) -
      0.014615 * Math.cos(2 * g) -
      0.040849 * Math.sin(2 * g));
  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);
  return { eqTime, decl };
}

/**
 * Computes sunrise, sunset, and golden-hour photo window using the NOAA solar
 * approximation. Defaults to IST (`+5.5` hours) for Indian events.
 *
 * @param lat - Latitude in decimal degrees.
 * @param lon - Longitude in decimal degrees.
 * @param isoDate - Event ISO date (`YYYY-MM-DD`).
 * @param tzOffsetHours - Timezone offset from UTC in hours (default `5.5` for IST).
 * @returns Computed {@link SunTimes}, or `null` if date is invalid or polar.
 */
export function computeSunTimes(
  lat: number,
  lon: number,
  isoDate: string,
  tzOffsetHours: number = IST_OFFSET_HOURS,
): SunTimes | null {
  if (!isIsoDate(isoDate)) return null;
  const { eqTime, decl } = solarAngles(dayOfYear(isoDate));
  const latRad = lat * DEG_TO_RAD;
  const cosHa =
    Math.cos(SOLAR_ZENITH_DEG * DEG_TO_RAD) / (Math.cos(latRad) * Math.cos(decl)) -
    Math.tan(latRad) * Math.tan(decl);
  if (cosHa < -1 || cosHa > 1) return null;
  const haDeg = Math.acos(cosHa) * RAD_TO_DEG;
  const tzMin = tzOffsetHours * MINUTES_PER_HOUR;
  const sunriseMin = Math.round(HALF_DAY_MIN - FOUR_MIN_PER_DEG * (lon + haDeg) - eqTime + tzMin);
  const sunsetMin = Math.round(HALF_DAY_MIN - FOUR_MIN_PER_DEG * (lon - haDeg) - eqTime + tzMin);
  const goldenStartMin = sunsetMin - GOLDEN_BEFORE_START_MIN;
  const goldenEndMin = sunsetMin - GOLDEN_BEFORE_END_MIN;
  return {
    sunriseMin,
    sunsetMin,
    goldenStartMin,
    goldenEndMin,
    sunriseLabel: formatClockMin(sunriseMin),
    sunsetLabel: formatClockMin(sunsetMin),
    goldenWindowLabel: `${formatClockMin(goldenStartMin)}–${formatClockMin(goldenEndMin)}`,
  };
}
