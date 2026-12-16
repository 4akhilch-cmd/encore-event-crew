import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createClimateHandler } from '../../api/climate';
import {
  getMostLikelyClimateRisk,
  recordLatestClimateSummary,
  summarizeClimate,
  type ClimateResponse,
} from '../../src/core/ag3/climate';
import {
  createCachedGetEndpoint,
  fetchValidatedJson,
  guardGetRequest,
  readQueryParam,
  TtlMapCache,
  UpstreamError,
} from '../../src/lib/ag3/fetch-helpers';
import { SlidingWindowRateLimiter } from '../../src/lib/ratelimit';
import { buildWeatherPanel } from '../../src/ui/ag3/tab-weather';
import {
  type FakeElement,
  installFakeDom,
  makeFakeResponse,
  makeFixturePlan,
} from './ag3-test-helpers';

function makeClimateFixture(): ClimateResponse {
  return {
    place: { name: 'Hyderabad', admin1: 'Telangana', lat: 17.385, lon: 78.4867 },
    days: [
      { date: '2024-07-12', rainMm: 0.2, maxC: 32, minC: 24 },
      { date: '2024-07-13', rainMm: 5.4, maxC: 30, minC: 23 },
      { date: '2024-07-14', rainMm: 24.0, maxC: 29, minC: 22 },
      { date: '2025-07-13', rainMm: 0, maxC: 34, minC: 25 },
      { date: '2025-07-14', rainMm: 3.1, maxC: 31, minC: 23 },
    ],
  };
}

describe('lib/ag3/fetch-helpers', () => {
  it('caches entries until TTL expiry and evicts oldest when full', () => {
    const defaultCache = new TtlMapCache<string>(10_000);
    defaultCache.set('x', 'y');
    expect(defaultCache.get('x')).toBe('y');

    let clock = 1000;
    const cache = new TtlMapCache<string>(500, { maxEntries: 2, now: () => clock });
    cache.set('a', '1');
    cache.set('b', '2');
    expect(cache.get('a')).toBe('1');
    cache.set('c', '3');
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBe('2');
    clock = 2000;
    expect(cache.get('b')).toBeUndefined();
  });

  it('reads query params from query map, array, or raw URL', () => {
    expect(readQueryParam({ headers: {}, query: { city: 'Pune' } }, 'city')).toBe('Pune');
    expect(readQueryParam({ headers: {}, query: { city: ['Goa', 'Pune'] } }, 'city')).toBe('Goa');
    expect(readQueryParam({ headers: {}, query: { city: [] } }, 'city')).toBe('');
    expect(
      readQueryParam({ headers: {}, url: '/api/climate?city=Jaipur&date=2026-07-14' }, 'city'),
    ).toBe('Jaipur');
    expect(readQueryParam({ headers: {}, url: '/api/climate?other=1' }, 'city')).toBe('');
    expect(readQueryParam({ headers: {}, url: '/api/climate' }, 'city')).toBe('');
    expect(readQueryParam({ headers: {} }, 'city')).toBe('');
  });

  it('enforces GET method and per-IP rate limiting', () => {
    const limiter = new SlidingWindowRateLimiter({ maxRequests: 1, windowMs: 60_000 });
    const postOut = makeFakeResponse();
    expect(guardGetRequest({ method: 'POST', headers: {} }, postOut.res, limiter)).toBe(false);
    expect(postOut.res.statusCode).toBe(405);

    const okOut = makeFakeResponse();
    expect(guardGetRequest({ method: 'GET', headers: {} }, okOut.res, limiter)).toBe(true);

    const limitedOut = makeFakeResponse();
    expect(guardGetRequest({ method: 'GET', headers: {} }, limitedOut.res, limiter)).toBe(false);
    expect(limitedOut.res.statusCode).toBe(429);
  });

  it('validates upstream JSON and wraps HTTP, schema, or network errors', async () => {
    const schema = z.object({ ok: z.boolean() });
    const good = await fetchValidatedJson({
      url: 'https://example.test/ok',
      schema,
      timeoutMs: 1000,
      fetchFn: () => Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })),
      errorMessage: 'upstream failed',
    });
    expect(good).toEqual({ ok: true });

    await expect(
      fetchValidatedJson({
        url: 'https://example.test/fail',
        schema,
        timeoutMs: 1000,
        fetchFn: () => Promise.resolve(new Response('err', { status: 500 })),
        errorMessage: 'upstream failed',
      }),
    ).rejects.toBeInstanceOf(UpstreamError);

    await expect(
      fetchValidatedJson({
        url: 'https://example.test/bad',
        schema,
        timeoutMs: 1000,
        fetchFn: () =>
          Promise.resolve(new Response(JSON.stringify({ ok: 'nope' }), { status: 200 })),
        errorMessage: 'bad schema',
      }),
    ).rejects.toThrow('bad schema');

    await expect(
      fetchValidatedJson({
        url: 'https://example.test/net',
        schema,
        timeoutMs: 1000,
        fetchFn: () => Promise.reject(new Error('network down')),
        errorMessage: 'net err',
      }),
    ).rejects.toThrow('net err');

    await expect(
      fetchValidatedJson({
        url: 'https://example.test/slow',
        schema,
        timeoutMs: 5,
        fetchFn: (_u, init) =>
          new Promise((_res, rej) => {
            init?.signal?.addEventListener('abort', () => {
              rej(new Error('aborted'));
            });
          }),
        errorMessage: 'timed out',
      }),
    ).rejects.toThrow('timed out');
  });

  it('handles non-UpstreamError fallback and default fetchFn in createCachedGetEndpoint', async () => {
    const prevFetch = globalThis.fetch;
    try {
      globalThis.fetch = vi.fn(() =>
        Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })),
      );
      const okEndpoint = createCachedGetEndpoint({
        cacheTtlMs: 5000,
        invalidQueryMessage: 'bad',
        fallbackErrorMessage: 'fallback err',
        parseQuery: () => ({ id: '1' }),
        cacheKey: (q) => q.id,
        load: async (_q, fn) => {
          const r = await fn('https://example.test/ok');
          return (await r.json()) as { ok: boolean };
        },
      });
      const okOut = makeFakeResponse();
      await okEndpoint({ method: 'GET', headers: {} }, okOut.res);
      expect(okOut.res.statusCode).toBe(200);

      const errEndpoint = createCachedGetEndpoint({
        cacheTtlMs: 5000,
        invalidQueryMessage: 'bad',
        fallbackErrorMessage: 'fallback err',
        parseQuery: () => ({ id: '2' }),
        cacheKey: (q) => q.id,
        load: () => Promise.reject(new Error('unexpected boom')),
      });
      const errOut = makeFakeResponse();
      await errEndpoint({ method: 'GET', headers: {} }, errOut.res);
      expect(errOut.res.statusCode).toBe(502);
      expect(errOut.json()).toEqual({ error: 'fallback err' });
    } finally {
      globalThis.fetch = prevFetch;
    }
  });
});

describe('core/ag3/climate', () => {
  it('computes rain odds, heavy rain, medians, hottest day, risk, and years', () => {
    const summary = summarizeClimate(makeClimateFixture(), 'outdoor');
    expect(summary.totalDays).toBe(5);
    expect(summary.rainyDays).toBe(3);
    expect(summary.rainChancePct).toBe(60);
    expect(summary.heavyRainChancePct).toBe(20);
    expect(summary.typicalHighC).toBe(31);
    expect(summary.typicalLowC).toBe(23);
    expect(summary.hottestC).toBe(34);
    expect(summary.riskLevel).toBe('high');
    expect(summary.needsPlanB).toBe(true);
    expect(summary.planBLabel).toContain('outdoor');
    expect(summary.yearStart).toBe(2024);
    expect(summary.yearEnd).toBe(2025);
    expect(summary.years).toHaveLength(2);
    expect(summary.mostLikelyDrill).toBe('heavy-rain');
  });

  it('handles dry heat, medium risk, low risk, and empty days', () => {
    const hot = summarizeClimate(
      {
        place: { name: 'Jaipur', admin1: 'Rajasthan', lat: 26.9, lon: 75.8 },
        days: [
          { date: '2024-05-10', rainMm: 0, maxC: 42, minC: 28 },
          { date: '2025-05-10', rainMm: 0, maxC: 40, minC: 27 },
        ],
      },
      'indoor',
    );
    expect(hot.needsPlanB).toBe(true);
    expect(hot.planBLabel).toBe('Plan B needed');
    expect(hot.mostLikelyDrill).toBe('power-cut');

    const mild = summarizeClimate({
      place: { name: 'Bengaluru', admin1: 'Karnataka', lat: 12.97, lon: 77.59 },
      days: [{ date: '2025-01-15', rainMm: 0, maxC: 28, minC: 16 }],
    });
    expect(mild.riskLevel).toBe('low');
    expect(mild.needsPlanB).toBe(false);
    expect(mild.mostLikelyDrill).toBe('extra-guests');

    const medium = summarizeClimate({
      place: { name: 'Pune', admin1: 'Maharashtra', lat: 18.5, lon: 73.8 },
      days: [
        { date: '2025-03-15', rainMm: 0, maxC: 36, minC: 21 },
        { date: '2024-03-15', rainMm: 0, maxC: 36, minC: 20 },
      ],
    });
    expect(medium.riskLevel).toBe('medium');

    const empty = summarizeClimate({
      place: { name: 'Empty', admin1: '', lat: 0, lon: 0 },
      days: [],
    });
    expect(empty.totalDays).toBe(0);
    expect(empty.rainChancePct).toBe(0);
    expect(empty.hottestC).toBe(0);

    const invalidYear = summarizeClimate({
      place: { name: 'Bad', admin1: '', lat: 0, lon: 0 },
      days: [
        { date: 'xxxx-01-01', rainMm: 1, maxC: 30, minC: 20 },
        { date: '2025-01-02', rainMm: 0, maxC: 32, minC: 22 },
      ],
    });
    expect(invalidYear.typicalHighC).toBe(31);
    expect(invalidYear.years).toHaveLength(1);
  });

  it('records latest summary and falls back seasonally by month', () => {
    recordLatestClimateSummary(null);
    expect(getMostLikelyClimateRisk('2026-07-14')).toBe('heavy-rain');
    expect(getMostLikelyClimateRisk('2026-04-20')).toBe('power-cut');
    expect(getMostLikelyClimateRisk('2026-12-10')).toBe('extra-guests');

    const summary = summarizeClimate(makeClimateFixture());
    recordLatestClimateSummary(summary);
    expect(getMostLikelyClimateRisk('2026-12-10')).toBe('heavy-rain');
    recordLatestClimateSummary(null);
  });
});

describe('api/climate', () => {
  it('validates query, fetches geocode + 10-year archive, and caches results', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('geocoding-api')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              results: [
                { name: 'Hyderabad', admin1: 'Telangana', latitude: 17.38, longitude: 78.48 },
              ],
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            daily: {
              time: ['2025-07-14', '2025-07-15', '2025-07-16', '2025-07-17', '2025-01-01'],
              precipitation_sum: [12.5, null, 2, 3, 0],
              temperature_2m_max: [31, 30, null, 29, 29],
              temperature_2m_min: [23, 22, 21, null, 15],
            },
          }),
          { status: 200 },
        ),
      );
    });

    const handler = createClimateHandler({
      fetchFn: fetchMock,
      now: () => new Date('2026-05-01T00:00:00.000Z'),
    });

    const bad = makeFakeResponse();
    await handler(
      { method: 'GET', headers: {}, url: '/api/climate?city=&date=nope' } as never,
      bad.res,
    );
    expect(bad.res.statusCode).toBe(400);

    const post = makeFakeResponse();
    await handler({ method: 'POST', headers: {} }, post.res);
    expect(post.res.statusCode).toBe(405);

    const first = makeFakeResponse();
    await handler(
      { method: 'GET', headers: {}, url: '/api/climate?city=Hyderabad&date=2026-07-14' } as never,
      first.res,
    );
    expect(first.res.statusCode).toBe(200);
    const body = first.json() as ClimateResponse;
    expect(body.place.name).toBe('Hyderabad');
    expect(body.days).toEqual([{ date: '2025-07-14', rainMm: 12.5, maxC: 31, minC: 23 }]);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const cached = makeFakeResponse();
    await handler(
      { method: 'GET', headers: {}, url: '/api/climate?city=hyderabad&date=2026-07-14' } as never,
      cached.res,
    );
    expect(cached.res.statusCode).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const earlyYear = makeFakeResponse();
    await handler(
      { method: 'GET', headers: {}, url: '/api/climate?city=Hyderabad&date=2026-01-15' } as never,
      earlyYear.res,
    );
    expect(earlyYear.res.statusCode).toBe(200);
  });

  it('falls back to global geocode and returns 502 on missing city or leap-day errors', async () => {
    let calls = 0;
    const handler = createClimateHandler({
      fetchFn: (url: string) => {
        calls += 1;
        if (url.includes('countryCode=IN')) {
          return Promise.resolve(new Response(JSON.stringify({ results: [] }), { status: 200 }));
        }
        if (url.includes('geocoding-api')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                results: [{ name: 'London', latitude: 51.5, longitude: -0.12 }],
              }),
              { status: 200 },
            ),
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              daily: {
                time: ['2025-02-28'],
                precipitation_sum: [4],
                temperature_2m_max: [10],
                temperature_2m_min: [4],
              },
            }),
            { status: 200 },
          ),
        );
      },
      now: () => new Date('2026-05-01T00:00:00.000Z'),
    });

    const ok = makeFakeResponse();
    await handler(
      { method: 'GET', headers: {}, url: '/api/climate?city=London&date=2028-02-29' } as never,
      ok.res,
    );
    expect(ok.res.statusCode).toBe(200);
    expect(calls).toBe(4);

    const notFoundHandler = createClimateHandler({
      fetchFn: () =>
        Promise.resolve(new Response(JSON.stringify({ results: [] }), { status: 200 })),
    });
    const miss = makeFakeResponse();
    await notFoundHandler(
      { method: 'GET', headers: {}, url: '/api/climate?city=Atlantis&date=2026-07-14' } as never,
      miss.res,
    );
    expect(miss.res.statusCode).toBe(502);
  });
});

describe('ui/ag3/tab-weather', () => {
  it('renders rain headline, 10-year strip chart, Plan B stamp, and error retry', async () => {
    const cleanup = installFakeDom();
    const prevFetch = globalThis.fetch;
    try {
      globalThis.fetch = vi.fn(() =>
        Promise.resolve(new Response(JSON.stringify(makeClimateFixture()), { status: 200 })),
      );
      const panel = buildWeatherPanel(makeFixturePlan()) as unknown as FakeElement;
      await new Promise((r) => setTimeout(r, 10));
      expect(panel.textContent).toContain('60% chance of rain in Hyderabad');
      expect(panel.textContent).toContain('Plan B urgently needed');
      expect(panel.textContent).toContain('Open-Meteo.com');

      globalThis.fetch = vi.fn(() =>
        Promise.resolve(new Response(JSON.stringify({ error: 'Service down' }), { status: 502 })),
      );
      const errPanel = buildWeatherPanel(
        makeFixturePlan({ city: undefined }),
      ) as unknown as FakeElement;
      await new Promise((r) => setTimeout(r, 10));
      expect(errPanel.textContent).toContain('Seasonal estimate');
      expect(errPanel.textContent).toContain('Retry');
    } finally {
      globalThis.fetch = prevFetch;
      cleanup();
    }
  });
});
