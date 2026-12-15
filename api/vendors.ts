/**
 * @module api/vendors
 * GET `/api/vendors?city=&category=` — Queries OpenStreetMap Nominatim for
 * real nearby event vendors, enforcing 1 req/sec global throttle, descriptive
 * User-Agent, 24 h in-memory cache, and strict Zod validation.
 */
import { z } from 'zod';
import { VENDOR_CATEGORIES, type VendorPlace, type VendorsResponse } from '../src/core/ag3/vendors';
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
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const NOMINATIM_MIN_GAP_MS = 1000;
const MAX_CITY_LENGTH = 80;
const MAX_RETURNED_VENDORS = 5;

const QuerySchema = z.object({
  city: z.string().trim().min(1).max(MAX_CITY_LENGTH),
  category: z.enum(VENDOR_CATEGORIES),
});

const NominatimItemSchema = z.object({
  name: z.string().optional(),
  display_name: z.string().min(1),
  lat: z.string(),
  lon: z.string(),
  address: z
    .object({
      suburb: z.string().optional(),
      neighbourhood: z.string().optional(),
      city_district: z.string().optional(),
      city: z.string().optional(),
      town: z.string().optional(),
      state: z.string().optional(),
    })
    .optional(),
});

const NominatimResponseSchema = z.array(NominatimItemSchema);

/** Injectable dependencies for testing `/api/vendors`. */
export interface VendorsHandlerDeps {
  readonly fetchFn?: FetchFn;
  readonly cache?: TtlMapCache<VendorsResponse>;
  readonly rateLimiter?: SlidingWindowRateLimiter;
  readonly now?: () => number;
  readonly sleep?: (ms: number) => Promise<void>;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}

function mapNominatimItems(
  raw: z.infer<typeof NominatimResponseSchema>,
  fallbackCity: string,
): VendorPlace[] {
  const seen = new Set<string>();
  const out: VendorPlace[] = [];
  for (const item of raw) {
    const trimmedName = item.name?.trim();
    const name =
      trimmedName && trimmedName.length > 0
        ? trimmedName
        : (item.display_name.split(',')[0]?.trim() ?? '');
    const lat = Number(item.lat);
    const lon = Number(item.lon);
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const addr = item.address;
    const area =
      addr?.suburb ??
      addr?.neighbourhood ??
      addr?.city_district ??
      addr?.city ??
      addr?.town ??
      fallbackCity;
    out.push({
      name,
      area,
      lat,
      lon,
      osmUrl: `https://www.openstreetmap.org/?mlat=${encodeURIComponent(String(lat))}&mlon=${encodeURIComponent(String(lon))}#map=17/${encodeURIComponent(String(lat))}/${encodeURIComponent(String(lon))}`,
    });
    if (out.length >= MAX_RETURNED_VENDORS) break;
  }
  return out;
}

async function queryNominatim(
  city: string,
  category: string,
  fetchFn: FetchFn,
): Promise<VendorsResponse> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&addressdetails=1&q=${encodeURIComponent(`${category} in ${city}`)}`;
  const raw = await fetchValidatedJson({
    url,
    schema: NominatimResponseSchema,
    timeoutMs: FETCH_TIMEOUT_MS,
    fetchFn,
    errorMessage: 'OpenStreetMap directory is busy. Please retry in a moment.',
  });
  return { vendors: mapNominatimItems(raw, city) };
}

/**
 * Creates the `/api/vendors` HTTP handler with a global 1 req/s Nominatim queue.
 *
 * @param deps - Optional dependency overrides for tests.
 * @returns Configured {@link ApiHandler}.
 */
export function createVendorsHandler(deps: VendorsHandlerDeps = {}): ApiHandler {
  const fetchFn: FetchFn = deps.fetchFn ?? ((url, init) => fetch(url, init));
  const cache = deps.cache ?? new TtlMapCache<VendorsResponse>(CACHE_TTL_MS);
  const limiter = deps.rateLimiter ?? new SlidingWindowRateLimiter();
  const now = deps.now ?? (() => Date.now());
  const sleep = deps.sleep ?? defaultSleep;
  let lastUpstreamAt = 0;

  return async (req: GetApiRequest, res: ApiResponse): Promise<void> => {
    if (!guardGetRequest(req, res, limiter)) return;
    const parsed = QuerySchema.safeParse({
      city: readQueryParam(req, 'city'),
      category: readQueryParam(req, 'category'),
    });
    if (!parsed.success) {
      sendJson(res, 400, { error: 'Provide a valid city and vendor category.' });
      return;
    }
    const { city, category } = parsed.data;
    const cacheKey = `${city.toLowerCase()}|${category}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      sendJson(res, 200, cached);
      return;
    }
    try {
      const gap = now() - lastUpstreamAt;
      if (lastUpstreamAt > 0 && gap < NOMINATIM_MIN_GAP_MS) {
        await sleep(NOMINATIM_MIN_GAP_MS - gap);
      }
      lastUpstreamAt = now();
      const payload = await queryNominatim(city, category, fetchFn);
      cache.set(cacheKey, payload);
      sendJson(res, 200, payload);
    } catch (error: unknown) {
      const message =
        error instanceof UpstreamError ? error.message : 'Vendor lookup failed. Please retry.';
      sendJson(res, 502, { error: message });
    }
  };
}

export default createVendorsHandler();
