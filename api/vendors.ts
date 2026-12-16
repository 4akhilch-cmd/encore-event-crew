/**
 * @module api/vendors
 * GET `/api/vendors?city=&category=` — Queries OpenStreetMap Nominatim for
 * real nearby event vendors, enforcing 1 req/sec global throttle, descriptive
 * User-Agent, 24 h in-memory cache, and strict Zod validation.
 */
import { z } from 'zod';
import {
  VENDOR_CATEGORIES,
  type VendorCategory,
  type VendorPlace,
  type VendorsResponse,
} from '../src/core/ag3/vendors';
import {
  AG3_FETCH_TIMEOUT_MS,
  AG3_MAX_CITY_LENGTH,
  createCachedGetEndpoint,
  fetchValidatedJson,
  readQueryParam,
  type CachedGetDeps,
  type FetchFn,
} from '../src/lib/ag3/fetch-helpers';
import type { ApiHandler } from '../src/lib/http';

/** Vercel serverless function configuration. */
export const config = { maxDuration: 30 };

const VENDORS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const NOMINATIM_MIN_GAP_MS = 1000;
const MAX_RETURNED_VENDORS = 5;
/** Stop trying more search phrasings once this many places are found. */
const ENOUGH_VENDORS = 3;

/**
 * OpenStreetMap names Indian businesses inconsistently, so each category is
 * searched with a few phrasings (most productive first) until enough places are found.
 */
const SEARCH_TERMS: Readonly<Record<VendorCategory, readonly string[]>> = {
  caterer: ['caterers', 'catering'],
  'banquet hall': ['convention centre', 'function hall', 'banquet hall'],
  decorator: ['decorators', 'event management'],
  photographer: ['photo studio', 'photographer'],
  DJ: ['DJ', 'sound system'],
  'wedding planner': ['wedding planner', 'event management'],
};

const QuerySchema = z.object({
  city: z.string().trim().min(1).max(AG3_MAX_CITY_LENGTH),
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
export interface VendorsHandlerDeps extends CachedGetDeps<VendorsResponse> {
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
  term: string,
  city: string,
  fetchFn: FetchFn,
): Promise<z.infer<typeof NominatimResponseSchema>> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&addressdetails=1&countrycodes=in&q=${encodeURIComponent(`${term} ${city}`)}`;
  return fetchValidatedJson({
    url,
    schema: NominatimResponseSchema,
    timeoutMs: AG3_FETCH_TIMEOUT_MS,
    fetchFn,
    errorMessage: 'OpenStreetMap directory is busy. Please retry in a moment.',
  });
}

async function searchCategoryPhrasings(
  category: VendorCategory,
  city: string,
  throttle: () => Promise<void>,
  fetchFn: FetchFn,
): Promise<VendorsResponse> {
  const raw: z.infer<typeof NominatimResponseSchema> = [];
  const unmatchedTerms: string[] = [];
  for (const term of SEARCH_TERMS[category]) {
    await throttle();
    const batch = await queryNominatim(term, city, fetchFn);
    if (batch.length === 0) unmatchedTerms.push(term);
    raw.push(...batch);
    if (mapNominatimItems(raw, city).length >= ENOUGH_VENDORS) break;
  }
  return {
    vendors: mapNominatimItems(raw, city),
    ...(unmatchedTerms.length > 0 ? { unmatchedTerms } : {}),
  };
}

/**
 * Creates the `/api/vendors` HTTP handler with a global 1 req/s Nominatim queue.
 *
 * @param deps - Optional dependency overrides for tests.
 * @returns Configured {@link ApiHandler}.
 */
export function createVendorsHandler(deps: VendorsHandlerDeps = {}): ApiHandler {
  const now = deps.now ?? (() => Date.now());
  const sleep = deps.sleep ?? defaultSleep;
  let lastUpstreamAt = 0;
  // Nominatim's usage policy allows at most one request per second.
  const throttle = async (): Promise<void> => {
    const gap = now() - lastUpstreamAt;
    if (lastUpstreamAt > 0 && gap < NOMINATIM_MIN_GAP_MS) {
      await sleep(NOMINATIM_MIN_GAP_MS - gap);
    }
    lastUpstreamAt = now();
  };

  return createCachedGetEndpoint(
    {
      cacheTtlMs: VENDORS_CACHE_TTL_MS,
      invalidQueryMessage: 'Provide a valid city and vendor category.',
      fallbackErrorMessage: 'Vendor lookup failed. Please retry.',
      parseQuery: (req) => {
        const res = QuerySchema.safeParse({
          city: readQueryParam(req, 'city'),
          category: readQueryParam(req, 'category'),
        });
        return res.success ? res.data : null;
      },
      cacheKey: (q) => `${q.city.toLowerCase()}|${q.category}`,
      load: (q, fetchFn) => searchCategoryPhrasings(q.category, q.city, throttle, fetchFn),
    },
    deps,
  );
}

export default createVendorsHandler();
