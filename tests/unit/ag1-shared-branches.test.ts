import { describe, expect, it, vi } from 'vitest';
import { createHealthHandler } from '../../api/health';
import { createMastermindHandler } from '../../api/mastermind';
import { baselineBudget } from '../../src/core/baseline';
import type { EventInput } from '../../src/core/types';
import type { GeminiClient } from '../../src/lib/gemini';
import { cosineSimilarity } from '../../src/lib/gemini-utils';
import type { ApiRequest, ApiResponse } from '../../src/lib/http';
import { aggregateSource, ensureAllWorkstreams } from '../../src/lib/orchestrator-helpers';
import { buildMastermindPrompt } from '../../src/lib/prompts';
import { extractClientIp, SlidingWindowRateLimiter } from '../../src/lib/ratelimit';

const INPUT: EventInput = {
  eventType: 'wedding',
  eventDate: '2027-02-22',
  budget: 600_000,
  guests: 150,
  city: 'Hyderabad',
  venue: 'outdoor',
  startTime: '18:00',
  today: '2026-12-16',
};

function mockApi(
  method: 'GET' | 'POST',
  body?: unknown,
  headers: Readonly<Record<string, string | string[] | undefined>> = {},
): {
  readonly req: ApiRequest;
  readonly res: ApiResponse;
  readonly getJson: () => unknown;
} {
  let raw = '';
  const req: ApiRequest = {
    method,
    headers: method === 'POST' ? { 'content-type': 'application/json', ...headers } : headers,
    body,
    socket: { remoteAddress: '10.0.0.1' },
  };
  const res: ApiResponse = {
    statusCode: 200,
    setHeader: () => undefined,
    end(chunk?: string) {
      if (chunk) raw += chunk;
    },
  };
  return { req, res, getJson: () => JSON.parse(raw) as unknown };
}

describe('shared files branch coverage', () => {
  it('covers prompts.ts with notes vs without notes and optional city/venue', () => {
    const withNotes = buildMastermindPrompt({ ...INPUT, notes: 'Live acoustic music' });
    expect(withNotes).toContain('User notes:');
    expect(withNotes).toContain('City: Hyderabad');
    const noNotes = buildMastermindPrompt({
      ...INPUT,
      notes: '   ',
      city: undefined,
      venue: undefined,
    });
    expect(noNotes).not.toContain('User notes:');
  });

  it('covers ratelimit.ts array headers, empty fallback, and bucket pruning', () => {
    expect(extractClientIp({ 'x-forwarded-for': ['1.2.3.4, 5.6.7.8'] })).toBe('1.2.3.4');
    expect(extractClientIp({ 'x-real-ip': [' 9.9.9.9 '] })).toBe('9.9.9.9');
    expect(extractClientIp({}, '  ')).toBe('unknown');

    let now = 1_000;
    const limiter = new SlidingWindowRateLimiter({
      maxRequests: 1,
      windowMs: 100,
      maxTrackedIps: 2,
      now: () => now,
    });
    expect(limiter.check('ip1').allowed).toBe(true);
    expect(limiter.check('ip1').allowed).toBe(false);
    now += 200;
    expect(limiter.check('ip2').allowed).toBe(true);
    expect(limiter.check('ip3').allowed).toBe(true);
    limiter.clear();
  });

  it('covers gemini-utils.ts cosineSimilarity edge cases', () => {
    expect(cosineSimilarity([], [])).toBe(0);
    expect(cosineSimilarity([1, 2], [1])).toBe(0);
    expect(cosineSimilarity([0, 0], [1, 2])).toBe(0);
    expect(cosineSimilarity([1, 0], [1, 0])).toBe(1);
  });

  it('covers orchestrator-helpers.ts aggregateSource and ensureAllWorkstreams', () => {
    expect(aggregateSource(['ai', 'ai'])).toBe('ai');
    expect(aggregateSource(['fallback', 'fallback'])).toBe('fallback');
    expect(aggregateSource(['ai', 'fallback'])).toBe('mixed');
    const filled = ensureAllWorkstreams({ summary: 'Sum', tasks: [] }, INPUT);
    expect(filled.tasks).toHaveLength(3);
  });

  it('covers baseline.ts baselineBudget when catering needs repair vs already sufficient', () => {
    const tight = baselineBudget({ ...INPUT, budget: 150_000, guests: 150 });
    expect(tight.reduce((a, l) => a + l.amount, 0)).toBe(150_000);
    const ample = baselineBudget({ ...INPUT, budget: 900_000, guests: 50 });
    expect(ample.reduce((a, l) => a + l.amount, 0)).toBe(900_000);
  });

  it('covers api/health.ts and api/mastermind.ts handlers', async () => {
    const health = createHealthHandler({ env: {} });
    const hCall = mockApi('GET');
    await health(hCall.req, hCall.res);
    expect(hCall.res.statusCode).toBe(200);
    expect((hCall.getJson() as { ok: boolean }).ok).toBe(true);

    const client: GeminiClient = {
      model: 'm',
      embedModel: 'e',
      generateJson: vi.fn().mockResolvedValue({
        summary: 'Plan summary',
        tasks: [
          { workstream: 'schedule', title: 'S', instructions: 'Build schedule' },
          { workstream: 'budget', title: 'B', instructions: 'Split budget' },
          { workstream: 'checklist', title: 'C', instructions: 'List items' },
        ],
      }),
      generateGroundedSearch: vi.fn(),
      embedTexts: vi.fn(),
    };
    const mm = createMastermindHandler({
      getClient: () => client,
      now: () => new Date('2026-12-16T06:00:00Z'),
    });
    const mCall = mockApi('POST', { input: INPUT });
    await mm(mCall.req, mCall.res);
    expect(mCall.res.statusCode).toBe(200);
    expect((mCall.getJson() as { source: string }).source).toBe('ai');
  });
});
