import { describe, expect, it, vi } from 'vitest';
import {
  classifyIndianAqi,
  getWeatherSummary,
  recordLatestClimateSummary,
  summarizeClimate,
  type ClimateResponse,
} from '../../src/core/ag3/climate';
import { computeSunTimes } from '../../src/core/ag3/sun';
import { createClimateHandler } from '../../api/climate';
import { buildWeatherPanel } from '../../src/ui/ag3/tab-weather';
import {
  type FakeElement,
  installFakeDom,
  makeFakeResponse,
  makeFixturePlan,
} from './ag3-test-helpers';

describe('core/ag3/sun', () => {
  it('computes accurate sunrise, sunset, and golden-hour window for Indian cities', () => {
    const hyd = computeSunTimes(17.385, 78.4867, '2026-11-15');
    expect(hyd).not.toBeNull();
    // Hyderabad mid-Nov sunset is ~5:40 PM IST (1055..1075 min)
    expect(hyd!.sunsetMin).toBeGreaterThan(1040);
    expect(hyd!.sunsetMin).toBeLessThan(1090);
    expect(hyd!.goldenStartMin).toBe(hyd!.sunsetMin - 37);
    expect(hyd!.goldenEndMin).toBe(hyd!.sunsetMin - 7);
    expect(hyd!.sunsetLabel).toContain('PM');
    expect(hyd!.sunriseLabel).toContain('AM');

    expect(computeSunTimes(17.38, 78.48, 'not-a-date')).toBeNull();
    // Polar summer (midnight sun) returns null
    expect(computeSunTimes(82, 0, '2026-06-21', 0)).toBeNull();
  });
});

describe('core/ag3/climate R1 extensions (AQI, comfort, forecast, cockpit getter)', () => {
  it('classifies all Indian CPCB AQI bands and flags Plan B for poor/severe air', () => {
    expect(
      classifyIndianAqi({ avgPm25: 15, maxPm25: 20, avgUsAqi: 50, sampleYear: 2025 }, 'Goa').band,
    ).toBe('Good');
    expect(
      classifyIndianAqi({ avgPm25: 45, maxPm25: 55, avgUsAqi: 120, sampleYear: 2025 }, 'Pune').band,
    ).toBe('Satisfactory');
    expect(
      classifyIndianAqi({ avgPm25: 75, maxPm25: 90, avgUsAqi: 160, sampleYear: 2025 }, 'Jaipur')
        .band,
    ).toBe('Moderate');
    expect(
      classifyIndianAqi({ avgPm25: 105, maxPm25: 130, avgUsAqi: 180, sampleYear: 2025 }, 'Delhi')
        .band,
    ).toBe('Poor');
    const vp = classifyIndianAqi(
      { avgPm25: 185, maxPm25: 240, avgUsAqi: 235, sampleYear: 2025 },
      'Delhi',
    );
    expect(vp.band).toBe('Very Poor');
    expect(vp.advice).toContain('air purifiers');
    expect(
      classifyIndianAqi({ avgPm25: 320, maxPm25: 400, avgUsAqi: 370, sampleYear: 2025 }, 'Delhi')
        .band,
    ).toBe('Severe');
  });

  it('computes guest comfort bands, sunset, AQI Plan B trigger, and getWeatherSummary cache', () => {
    const delhiNov: ClimateResponse = {
      place: { name: 'Delhi', admin1: 'Delhi', lat: 28.61, lon: 77.21 },
      days: [
        { date: '2024-11-15', rainMm: 0, maxC: 26, minC: 12, feelsLikeC: 25 },
        { date: '2025-11-15', rainMm: 0, maxC: 27, minC: 13, feelsLikeC: 26 },
      ],
      airQuality: { avgPm25: 195, maxPm25: 260, avgUsAqi: 245, sampleYear: 2025 },
    };
    const plan = makeFixturePlan({ city: 'Delhi', eventDate: '2026-11-15', venue: 'outdoor' });
    const summary = summarizeClimate(delhiNov, 'outdoor', '2026-11-15');
    expect(summary.rainChancePct).toBe(0);
    expect(summary.aqi?.band).toBe('Very Poor');
    expect(summary.needsPlanB).toBe(true);
    expect(summary.comfortAdvice).toContain('heaters');
    expect(summary.sun).not.toBeNull();

    recordLatestClimateSummary(summary, plan);
    expect(getWeatherSummary(plan)).toEqual(summary);
    recordLatestClimateSummary(null);
    expect(getWeatherSummary(plan)).toBeNull();
  });

  it('uses Open-Meteo live forecast API when event is within 16 days and attaches airQuality', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('geocoding-api')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              results: [{ name: 'Delhi', admin1: 'Delhi', latitude: 28.61, longitude: 77.21 }],
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('air-quality-api')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ hourly: { pm2_5: [180, 200, null], us_aqi: [230, 250] } }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            daily: {
              time: ['2026-05-05', '2026-05-06', '2026-05-07'],
              precipitation_sum: [0, 0, 0],
              temperature_2m_max: [40, 41, 39],
              temperature_2m_min: [26, 27, 25],
              apparent_temperature_max: [42, 43, 41],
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
    const out = makeFakeResponse();
    await handler(
      { method: 'GET', headers: {}, url: '/api/climate?city=Delhi&date=2026-05-06' } as never,
      out.res,
    );
    expect(out.res.statusCode).toBe(200);
    const body = out.json() as ClimateResponse;
    expect(body.isForecast).toBe(true);
    expect(body.airQuality?.avgPm25).toBe(190);
    expect(body.days[0]?.feelsLikeC).toBe(42);
  });

  it('renders 10-year temperature band chart, sunset, and AQI badge in Weather tab when rain is 0%', async () => {
    const cleanup = installFakeDom();
    const prevFetch = globalThis.fetch;
    try {
      globalThis.fetch = vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              place: { name: 'Delhi', admin1: 'Delhi', lat: 28.61, lon: 77.21 },
              days: [
                { date: '2024-11-15', rainMm: 0, maxC: 27, minC: 13, feelsLikeC: 26 },
                { date: '2025-11-15', rainMm: 0, maxC: 28, minC: 14, feelsLikeC: 27 },
              ],
              isForecast: false,
              airQuality: { avgPm25: 195, maxPm25: 250, avgUsAqi: 245, sampleYear: 2025 },
            }),
            { status: 200 },
          ),
        ),
      );
      const panel = buildWeatherPanel(
        makeFixturePlan({ city: 'Delhi', eventDate: '2026-11-15', venue: 'outdoor' }),
      ) as unknown as FakeElement;
      await new Promise((r) => setTimeout(r, 15));
      expect(panel.textContent).toContain('temperature band');
      expect(panel.textContent).toContain('Golden-hour photos');
      expect(panel.textContent).toContain('Very Poor');
      expect(panel.textContent).toContain('air purifiers');
    } finally {
      globalThis.fetch = prevFetch;
      cleanup();
    }
  });
});
