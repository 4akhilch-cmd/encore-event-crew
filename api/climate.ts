/**
 * @module api/climate
 * GET `/api/climate?city=&date=YYYY-MM-DD` — Fetches 10 years of real daily
 * weather around the event's month-day (±3 days) from Open-Meteo's free
 * Geocoding and Historical Weather APIs, with 8 s timeouts and a 6 h cache.
 */
import { z } from 'zod';
import type { ClimateDay, ClimatePlace, ClimateResponse } from '../src/core/ag3/climate';
import { addDays, isIsoDate } from '../src/core/dates';
import {
  fetchValidatedJson,
  guardGetRequest,
  readQueryParam,
  TtlMapCache,
  UpstreamError,
  type FetchFn,
  type GetApiRequest,
} from '../src/lib/ag3/fetch-helpers';
import { sendJson, type ApiHandler, type ApiResponse } from '../src/lib/http';
import { SlidingWindowRateLimiter } from '../src/lib/ratelimit';

/** Vercel serverless function configuration. */
export const config = { maxDuration: 30 };

const FETCH_TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const HISTORY_YEARS = 10;
const WINDOW_HALF_DAYS = 3;
const ARCHIVE_LAG_DAYS = 5;
const MAX_CITY_LENGTH = 80;
const ISO_DATE_LENGTH = 10;

const QuerySchema = z.object({
  city: z.string().trim().min(1).max(MAX_CITY_LENGTH),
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

const ArchiveSchema = z.object({
  daily: z.object({
    time: z.array(z.string()),
    precipitation_sum: z.array(z.number().nullable()),
    temperature_2m_max: z.array(z.number().nullable()),
    temperature_2m_min: z.array(z.number().nullable()),
  }),
});

/** Injectable dependencies for testing `/api/climate`. */
export interface ClimateHandlerDeps {
  readonly fetchFn?: FetchFn;
  readonly cache?: TtlMapCache<ClimateResponse>;
  readonly rateLimiter?: SlidingWindowRateLimiter;
  readonly now?: () => Date;
}

function toYearDate(year: number, monthDay: string): string {
  const candidate = `${String(year)}-${monthDay}`;
  return isIsoDate(candidate) ? candidate : `${String(year)}-02-28`;
}

function buildTargetWindow(
  eventDate: string,
  now: Date,
): { readonly startDate: string; readonly endDate: string; readonly targetDates: Set<string> } {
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
  return { startDate: minDate, endDate: maxDate, targetDates };
}

async function geocodeCity(city: string, fetchFn: FetchFn): Promise<ClimatePlace> {
  const base = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`;
  const first = await fetchValidatedJson({
    url: `${base}&countryCode=IN`,
    schema: GeocodeSchema,
    timeoutMs: FETCH_TIMEOUT_MS,
    fetchFn,
    errorMessage: 'Could not reach the location service. Please try again shortly.',
  });
  let hit = first.results?.[0];
  if (!hit) {
    const fallback = await fetchValidatedJson({
      url: base,
      schema: GeocodeSchema,
      timeoutMs: FETCH_TIMEOUT_MS,
      fetchFn,
      errorMessage: 'Could not reach the location service. Please try again shortly.',
    });
    hit = fallback.results?.[0];
  }
  if (!hit) {
    throw new UpstreamError(`Could not find "${city}". Try a nearby major city.`);
  }
  return { name: hit.name, admin1: hit.admin1 ?? '', lat: hit.latitude, lon: hit.longitude };
}

function extractDays(
  daily: z.infer<typeof ArchiveSchema>['daily'],
  targetDates: ReadonlySet<string>,
): ClimateDay[] {
  const days: ClimateDay[] = [];
  for (let i = 0; i < daily.time.length; i += 1) {
    const date = daily.time[i];
    if (!date || !targetDates.has(date)) continue;
    const rainMm = daily.precipitation_sum[i];
    const maxC = daily.temperature_2m_max[i];
    const minC = daily.temperature_2m_min[i];
    if (rainMm === null || rainMm === undefined) continue;
    if (maxC === null || maxC === undefined) continue;
    if (minC === null || minC === undefined) continue;
    days.push({ date, rainMm, maxC, minC });
  }
  return days;
}

async function fetchHistory(
  place: ClimatePlace,
  eventDate: string,
  now: Date,
  fetchFn: FetchFn,
): Promise<ClimateDay[]> {
  const { startDate, endDate, targetDates } = buildTargetWindow(eventDate, now);
  const url =
    `https://archive-api.open-meteo.com/v1/archive` +
    `?latitude=${encodeURIComponent(String(place.lat))}` +
    `&longitude=${encodeURIComponent(String(place.lon))}` +
    `&start_date=${encodeURIComponent(startDate)}` +
    `&end_date=${encodeURIComponent(endDate)}` +
    `&daily=precipitation_sum,temperature_2m_max,temperature_2m_min` +
    `&timezone=Asia%2FKolkata`;
  const archive = await fetchValidatedJson({
    url,
    schema: ArchiveSchema,
    timeoutMs: FETCH_TIMEOUT_MS,
    fetchFn,
    errorMessage: 'Historical weather service is temporarily unavailable. Please retry.',
  });
  return extractDays(archive.daily, targetDates);
}

/**
 * Creates the `/api/climate` HTTP handler.
 *
 * @param deps - Optional dependency overrides for tests.
 * @returns Configured {@link ApiHandler}.
 */
export function createClimateHandler(deps: ClimateHandlerDeps = {}): ApiHandler {
  const fetchFn: FetchFn = deps.fetchFn ?? ((url, init) => fetch(url, init));
  const cache = deps.cache ?? new TtlMapCache<ClimateResponse>(CACHE_TTL_MS);
  const limiter = deps.rateLimiter ?? new SlidingWindowRateLimiter();
  const now = deps.now ?? (() => new Date());

  return async (req: GetApiRequest, res: ApiResponse): Promise<void> => {
    if (!guardGetRequest(req, res, limiter)) return;
    const parsed = QuerySchema.safeParse({
      city: readQueryParam(req, 'city'),
      date: readQueryParam(req, 'date'),
    });
    if (!parsed.success) {
      sendJson(res, 400, { error: 'Provide a valid city and date (YYYY-MM-DD).' });
      return;
    }
    const { city, date } = parsed.data;
    const cacheKey = `${city.toLowerCase()}|${date.slice(5, ISO_DATE_LENGTH)}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      sendJson(res, 200, cached);
      return;
    }
    try {
      const place = await geocodeCity(city, fetchFn);
      const days = await fetchHistory(place, date, now(), fetchFn);
      const payload: ClimateResponse = { place, days };
      cache.set(cacheKey, payload);
      sendJson(res, 200, payload);
    } catch (error: unknown) {
      const message =
        error instanceof UpstreamError
          ? error.message
          : 'Weather service failed. Please try again.';
      sendJson(res, 502, { error: message });
    }
  };
}

export default createClimateHandler();
