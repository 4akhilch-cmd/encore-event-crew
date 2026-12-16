import { describe, expect, it, vi } from 'vitest';
import { createVendorsHandler } from '../../api/vendors';
import {
  budgetAmountForCategory,
  buildGoogleMapsUrl,
  summarizeQuotes,
  type VendorsResponse,
} from '../../src/core/ag3/vendors';
import { buildVendorsPanel } from '../../src/ui/ag3/tab-vendors';
import {
  type FakeElement,
  installFakeDom,
  makeFakeResponse,
  makeFixturePlan,
} from './ag3-test-helpers';

describe('core/ag3/vendors', () => {
  it('computes quote tracker totals, Crew estimate vs Quoted badges, and category budgets', () => {
    const plan = makeFixturePlan();
    expect(budgetAmountForCategory(plan, 'caterer')).toBe(180000);
    expect(budgetAmountForCategory(plan, 'wedding planner')).toBe(100000);
    expect(buildGoogleMapsUrl({ lat: 17.44, lon: 78.35 })).toBe(
      'https://www.google.com/maps/search/?api=1&query=17.44%2C78.35',
    );

    const summary = summarizeQuotes(plan.budget, {
      'Catering & Food': 195000,
      'Decor & Lighting': 55000,
    });
    expect(summary.quotedCount).toBe(2);
    expect(summary.totalQuotedSoFar).toBe(250000);
    expect(summary.totalPlanned).toBe(500000);
    expect(summary.projectedTotal).toBe(510000);
    expect(summary.projectedDiff).toBe(10000);
    expect(summary.lines[0]?.badge).toBe('Crew estimate');
    expect(summary.lines[1]?.badge).toBe('Quoted');
    expect(summary.lines[1]?.diff).toBe(15000);
  });
});

describe('api/vendors', () => {
  it('validates query, throttles 1 req/s, caches 24h, and maps up to 5 unique OSM places', async () => {
    let clock = 5000;
    const sleeps: number[] = [];
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify([
            {
              name: 'Royal Caterers',
              display_name: 'Royal Caterers, Banjara Hills, Hyderabad',
              lat: '17.41',
              lon: '78.44',
              address: { suburb: 'Banjara Hills' },
            },
            {
              name: 'Royal Caterers',
              display_name: 'Duplicate entry',
              lat: '17.41',
              lon: '78.44',
            },
            {
              display_name: 'Spice Kitchen, Jubilee Hills',
              lat: '17.43',
              lon: '78.41',
              address: { neighbourhood: 'Jubilee Hills' },
            },
            {
              name: 'Bad Coords',
              display_name: 'Bad Coords',
              lat: 'not-a-num',
              lon: '78.41',
            },
            {
              name: 'Third Place',
              display_name: 'Third Place, Hyderabad',
              lat: '17.44',
              lon: '78.42',
            },
            {
              name: 'Fourth Place',
              display_name: 'Fourth Place, Hyderabad',
              lat: '17.45',
              lon: '78.43',
              address: { city_district: 'Central' },
            },
            {
              name: 'Fifth Place',
              display_name: 'Fifth Place, Hyderabad',
              lat: '17.46',
              lon: '78.44',
              address: { city: 'Hyderabad' },
            },
            {
              name: 'Sixth Place',
              display_name: 'Sixth Place, Hyderabad',
              lat: '17.47',
              lon: '78.45',
              address: { town: 'Secunderabad' },
            },
          ]),
          { status: 200 },
        ),
      ),
    );

    const handler = createVendorsHandler({
      fetchFn: fetchMock,
      now: () => clock,
      sleep: (ms) => {
        sleeps.push(ms);
        clock += ms;
        return Promise.resolve();
      },
    });

    const bad = makeFakeResponse();
    await handler(
      { method: 'GET', headers: {}, url: '/api/vendors?city=&category=invalid' } as never,
      bad.res,
    );
    expect(bad.res.statusCode).toBe(400);

    const post = makeFakeResponse();
    await handler({ method: 'POST', headers: {} }, post.res);
    expect(post.res.statusCode).toBe(405);

    const first = makeFakeResponse();
    await handler(
      { method: 'GET', headers: {}, url: '/api/vendors?city=Hyderabad&category=caterer' } as never,
      first.res,
    );
    expect(first.res.statusCode).toBe(200);
    const body = first.json() as VendorsResponse;
    expect(body.vendors).toHaveLength(5);
    expect(body.vendors[0]?.area).toBe('Banjara Hills');
    expect(body.vendors[0]?.osmUrl).toContain('openstreetmap.org/?mlat=17.41');

    // Cache hit does not call upstream
    const cached = makeFakeResponse();
    await handler(
      { method: 'GET', headers: {}, url: '/api/vendors?city=hyderabad&category=caterer' } as never,
      cached.res,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Second uncached category within 1s triggers global throttle sleep
    clock += 200;
    const second = makeFakeResponse();
    await handler(
      { method: 'GET', headers: {}, url: '/api/vendors?city=Hyderabad&category=DJ' } as never,
      second.res,
    );
    expect(sleeps).toEqual([800]);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Upstream failure returns typed 502
    const errHandler = createVendorsHandler({
      fetchFn: () => Promise.resolve(new Response('err', { status: 503 })),
    });
    const failed = makeFakeResponse();
    await errHandler(
      { method: 'GET', headers: {}, url: '/api/vendors?city=Pune&category=DJ' } as never,
      failed.res,
    );
    expect(failed.res.statusCode).toBe(502);

    // Unmatched phrasings are reported as hints
    const emptyHandler = createVendorsHandler({
      fetchFn: () => Promise.resolve(new Response(JSON.stringify([]), { status: 200 })),
      sleep: () => Promise.resolve(),
    });
    const emptyOut = makeFakeResponse();
    await emptyHandler(
      { method: 'GET', headers: {}, url: '/api/vendors?city=SmallTown&category=DJ' } as never,
      emptyOut.res,
    );
    expect(emptyOut.res.statusCode).toBe(200);
    expect((emptyOut.json() as VendorsResponse).unmatchedTerms).toEqual(['DJ', 'sound system']);
  });
});

describe('ui/ag3/tab-vendors', () => {
  it('renders nearby vendor cards, OSM credit, and interactive quote tracker', async () => {
    const cleanup = installFakeDom();
    const prevFetch = globalThis.fetch;
    try {
      globalThis.fetch = vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              vendors: [
                {
                  name: 'Deccan Caterers',
                  area: 'Gachibowli',
                  lat: 17.44,
                  lon: 78.35,
                  osmUrl: 'https://www.openstreetmap.org/?mlat=17.44&mlon=78.35#map=17/17.44/78.35',
                },
              ],
              unmatchedTerms: ['catering'],
            }),
            { status: 200 },
          ),
        ),
      );
      const panel = buildVendorsPanel(makeFixturePlan()) as unknown as FakeElement;
      await new Promise((r) => setTimeout(r, 10));
      expect(panel.textContent).toContain('Deccan Caterers');
      expect(panel.textContent).toContain('Open in Google Maps');
      expect(panel.textContent).toContain('No OpenStreetMap matches for "catering"');
      expect(panel.textContent).toContain('OpenStreetMap contributors');
      expect(panel.textContent).toContain('Quote tracker');
      expect(panel.textContent).toContain('Crew estimate');

      const quoteInput = panel.queryAll((n) => n.id === 'ag3-quote-0')[0];
      if (quoteInput) {
        quoteInput.value = '160000';
        quoteInput.dispatch('change');
      }
      expect(panel.textContent).toContain('Quoted');
    } finally {
      globalThis.fetch = prevFetch;
      cleanup();
    }
  });
  it('tries the next search phrasing when OpenStreetMap finds too few places', async () => {
    const hit = (name: string) => ({
      name,
      display_name: `${name}, Hyderabad`,
      lat: '17.4',
      lon: '78.4',
    });
    const pages = [[], [hit('Annapurna Caterers'), hit('Spice Kitchen'), hit('Royal Feast')]];
    const urls: string[] = [];
    const fetchFn = (url: string): Promise<Response> => {
      urls.push(url);
      return Promise.resolve(new Response(JSON.stringify(pages.shift() ?? []), { status: 200 }));
    };
    const handler = createVendorsHandler({
      fetchFn: fetchFn,
      sleep: () => Promise.resolve(),
    });
    const out = makeFakeResponse();
    await handler(
      { method: 'GET', headers: {}, url: '/api/vendors?city=Hyderabad&category=caterer' } as never,
      out.res,
    );
    expect((out.json() as VendorsResponse).vendors.map((v) => v.name)).toEqual([
      'Annapurna Caterers',
      'Spice Kitchen',
      'Royal Feast',
    ]);
    expect(urls).toHaveLength(2);
    expect(urls[1]).toContain('catering');
  });
});
