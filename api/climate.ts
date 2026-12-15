/**
 * @module api/climate
 * GET `/api/climate?city=&date=YYYY-MM-DD` — Fetches 10 years of real daily
 * weather (or 16-day live forecast when event is within 16 days), feels-like
 * apparent temperature, and historical Open-Meteo Air Quality PM2.5/US-AQI.
 */
import { z } from 'zod';
import type {
  ClimateAirQualityRaw,
  ClimateDay,
  ClimatePlace,
  ClimateResponse,
} from '../src/core/ag3/climate';
import { addDays, daysBetween, isIsoDate } from '../src/core/dates';
import {
  AG3_FETCH_TIMEOUT_MS,
  AG3_MAX_CITY_LENGTH,
  createCachedGetEndpoint,
  fetchValidatedJson,
  readQueryParam,
  UpstreamError,
  type CachedGetDeps,
  type FetchFn,
} from '../src/lib/ag3/fetch-helpers';
import type { ApiHandler } from '../src/lib/http';

/** Vercel serverless function configuration. */
export const config = { maxDuration: 30 };

const CLIMATE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const HISTORY_YEARS = 10;
const WINDOW_HALF_DAYS = 3;
const ARCHIVE_LAG_DAYS = 5;
const LIVE_FORECAST_HORIZON_DAYS = 16;
const ISO_DATE_LENGTH = 10;
const ROUND_TENTH = 10;

const QuerySchema = z.object({
  city: z.string().trim().min(1).max(AG3_MAX_CITY_LENGTH),
  date: z.string().refine(isIsoDate, 'Invalid ISO date'),
});

const GeocodeSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string().min(1),
        admin1: z.string().optional(),
        latitude: z.number(),
        longitude: z.number(),
      }),
    )
    .optional(),
});

const DailyWeatherSchema = z.object({
  daily: z.object({
    time: z.array(z.string()),
    precipitation_sum: z.array(z.number().nullable()),
    temperature_2m_max: z.array(z.number().nullable()),
    temperature_2m_min: z.array(z.number().nullable()),
    apparent_temperature_max: z.array(z.number().nullable()).optional(),
  }),
});

const AirQualitySchema = z.object({
  hourly: z.object({
    pm2_5: z.array(z.number().nullable()).optional(),
    us_aqi: z.array(z.number().nullable()).optional(),
  }),
});

/** Injectable dependencies for testing `/api/climate`. */
export interface ClimateHandlerDeps extends CachedGetDeps<ClimateResponse> {
  readonly now?: () => Date;
}

function toYearDate(year: number, monthDay: string): string {
  const candidate = `${String(year)}-${monthDay}`;
  return isIsoDate(candidate) ? candidate : `${String(year)}-02-28`;
}

function buildTargetWindow(
  eventDate: string,
  now: Date,
): {
  readonly startDate: string;
  readonly endDate: string;
  readonly endYear: number;
  readonly targetDates: Set<string>;
} {
  const todayIso = now.toISOString().slice(0, ISO_DATE_LENGTH);
  const cutoffIso = addDays(todayIso, -ARCHIVE_LAG_DAYS);
  const monthDay = eventDate.slice(5, ISO_DATE_LENGTH);
  const currentYear = now.getUTCFullYear();
  const thisYearEnd = addDays(toYearDate(currentYear, monthDay), WINDOW_HALF_DAYS);
  const endYear = thisYearEnd <= cutoffIso ? currentYear : currentYear - 1;
  const startYear = endYear - (HISTORY_YEARS - 1);
  const targetDates = new Set<string>();
  let minDate = '';
  let maxDate = '';
  for (let year = startYear; year <= endYear; year += 1) {
    const center = toYearDate(year, monthDay);
    for (let offset = -WINDOW_HALF_DAYS; offset <= WINDOW_HALF_DAYS; offset += 1) {
      const iso = addDays(center, offset);
      targetDates.add(iso);
      if (!minDate || iso < minDate) minDate = iso;
      if (!maxDate || iso > maxDate) maxDate = iso;
    }
  }
  return { startDate: minDate, endDate: maxDate, endYear, targetDates };
}

async function geocodeCity(city: string, fetchFn: FetchFn): Promise<ClimatePlace> {
  const base = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`;
  const first = await fetchValidatedJson({
    url: `${base}&countryCode=IN`,
    schema: GeocodeSchema,
    timeoutMs: AG3_FETCH_TIMEOUT_MS,
    fetchFn,
    errorMessage: 'Could not reach the location service. Please try again shortly.',
  });
  let hit = first.results?.[0];
  if (!hit) {
    const fallback = await fetchValidatedJson({
      url: base,
      schema: GeocodeSchema,
      timeoutMs: AG3_FETCH_TIMEOUT_MS,
      fetchFn,
      errorMessage: 'Could not reach the location service. Please try again shortly.',
    });
    hit = fallback.results?.[0];
  }
  if (!hit) throw new UpstreamError(`Could not find "${city}". Try a nearby major city.`);
  return { name: hit.name, admin1: hit.admin1 ?? '', lat: hit.latitude, lon: hit.longitude };
}

function extractDays(
  daily: z.infer<typeof DailyWeatherSchema>['daily'],
  targetDates: ReadonlySet<string> | null,
): ClimateDay[] {
  const days: ClimateDay[] = [];
  for (let i = 0; i < daily.time.length; i += 1) {
    const date = daily.time[i];
    if (!date || (targetDates && !targetDates.has(date))) continue;
    const rainMm = daily.precipitation_sum[i];
    const maxC = daily.temperature_2m_max[i];
    const minC = daily.temperature_2m_min[i];
    if (rainMm === null || rainMm === undefined) continue;
    if (maxC === null || maxC === undefined) continue;
    if (minC === null || minC === undefined) continue;
    const feels = daily.apparent_temperature_max?.[i];
    days.push({
      date,
      rainMm,
      maxC,
      minC,
      ...(feels !== null && feels !== undefined ? { feelsLikeC: feels } : {}),
    });
  }
  return days;
}

async function fetchAirQualitySafe(
  place: ClimatePlace,
  eventDate: string,
  sampleYear: number,
  fetchFn: FetchFn,
): Promise<ClimateAirQualityRaw | undefined> {
  const center = toYearDate(sampleYear, eventDate.slice(5, ISO_DATE_LENGTH));
  const start = addDays(center, -WINDOW_HALF_DAYS);
  const end = addDays(center, WINDOW_HALF_DAYS);
  const url =
    `https://air-quality-api.open-meteo.com/v1/air-quality` +
    `?latitude=${encodeURIComponent(String(place.lat))}` +
    `&longitude=${encodeURIComponent(String(place.lon))}` +
    `&start_date=${encodeURIComponent(start)}` +
    `&end_date=${encodeURIComponent(end)}` +
    `&hourly=pm2_5,us_aqi&timezone=Asia%2FKolkata`;
  try {
    const data = await fetchValidatedJson({
      url,
      schema: AirQualitySchema,
      timeoutMs: AG3_FETCH_TIMEOUT_MS,
      fetchFn,
      errorMessage: 'Air quality unavailable.',
    });
    const pm = (data.hourly.pm2_5 ?? []).filter((v): v is number => v !== null);
    if (pm.length === 0) return undefined;
    const aqi = (data.hourly.us_aqi ?? []).filter((v): v is number => v !== null);
    const avgPm25 =
      Math.round((pm.reduce((s, v) => s + v, 0) / pm.length) * ROUND_TENTH) / ROUND_TENTH;
    const maxPm25 = Math.round(Math.max(...pm) * ROUND_TENTH) / ROUND_TENTH;
    const avgUsAqi = aqi.length > 0 ? Math.round(aqi.reduce((s, v) => s + v, 0) / aqi.length) : 0;
    return { avgPm25, maxPm25, avgUsAqi, sampleYear };
  } catch {
    return undefined;
  }
}

const DAILY_FIELDS =
  'precipitation_sum,temperature_2m_max,temperature_2m_min,apparent_temperature_max';

async function loadForecast(
  place: ClimatePlace,
  eventDate: string,
  now: Date,
  fetchFn: FetchFn,
): Promise<ClimateResponse> {
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${encodeURIComponent(String(place.lat))}&longitude=${encodeURIComponent(String(place.lon))}` +
    `&daily=${DAILY_FIELDS}&forecast_days=16&timezone=Asia%2FKolkata`;
  const fc = await fetchValidatedJson({
    url,
    schema: DailyWeatherSchema,
    timeoutMs: AG3_FETCH_TIMEOUT_MS,
    fetchFn,
    errorMessage: 'Forecast service is temporarily unavailable. Please retry.',
  });
  const target = new Set([addDays(eventDate, -1), eventDate, addDays(eventDate, 1)]);
  const airQuality = await fetchAirQualitySafe(place, eventDate, now.getUTCFullYear() - 1, fetchFn);
  return {
    place,
    days: extractDays(fc.daily, target),
    isForecast: true,
    ...(airQuality ? { airQuality } : {}),
  };
}

async function loadClimateData(
  city: string,
  eventDate: string,
  now: Date,
  fetchFn: FetchFn,
): Promise<ClimateResponse> {
  const place = await geocodeCity(city, fetchFn);
  const ahead = daysBetween(now.toISOString().slice(0, ISO_DATE_LENGTH), eventDate);
  if (ahead >= 0 && ahead <= LIVE_FORECAST_HORIZON_DAYS) {
    return loadForecast(place, eventDate, now, fetchFn);
  }
  const { startDate, endDate, endYear, targetDates } = buildTargetWindow(eventDate, now);
  const url =
    `https://archive-api.open-meteo.com/v1/archive` +
    `?latitude=${encodeURIComponent(String(place.lat))}&longitude=${encodeURIComponent(String(place.lon))}` +
    `&start_date=${encodeURIComponent(startDate)}&end_date=${encodeURIComponent(endDate)}` +
    `&daily=${DAILY_FIELDS}&timezone=Asia%2FKolkata`;
  const archive = await fetchValidatedJson({
    url,
    schema: DailyWeatherSchema,
    timeoutMs: AG3_FETCH_TIMEOUT_MS,
    fetchFn,
    errorMessage: 'Historical weather service is temporarily unavailable. Please retry.',
  });
  const airQuality = await fetchAirQualitySafe(place, eventDate, endYear, fetchFn);
  return {
    place,
    days: extractDays(archive.daily, targetDates),
    isForecast: false,
    ...(airQuality ? { airQuality } : {}),
  };
}

/**
 * Creates the `/api/climate` HTTP handler.
 *
 * @param deps - Optional dependency overrides for tests.
 * @returns Configured {@link ApiHandler}.
 */
export function createClimateHandler(deps: ClimateHandlerDeps = {}): ApiHandler {
  const now = deps.now ?? (() => new Date());
  return createCachedGetEndpoint(
    {
      cacheTtlMs: CLIMATE_CACHE_TTL_MS,
      invalidQueryMessage: 'Provide a valid city and date (YYYY-MM-DD).',
      fallbackErrorMessage: 'Weather service failed. Please try again.',
      parseQuery: (req) => {
        const res = QuerySchema.safeParse({
          city: readQueryParam(req, 'city'),
          date: readQueryParam(req, 'date'),
        });
        return res.success ? res.data : null;
      },
      cacheKey: (q) => `${q.city.toLowerCase()}|${q.date}`,
      load: (q, fetchFn) => loadClimateData(q.city, q.date, now(), fetchFn),
    },
    deps,
  );
}

export default createClimateHandler();
