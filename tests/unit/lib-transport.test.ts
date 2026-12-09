import { describe, expect, it, vi } from 'vitest';
import type { Artifact, EventInput, MastermindTask } from '../../src/core/types';
import { createHttpTransport, type FetchFn } from '../../src/lib/transport';

const sampleInput: EventInput = {
  eventType: 'wedding',
  eventDate: '2027-02-22',
  budget: 600_000,
  guests: 150,
  today: '2026-12-09',
};

const sampleTask: MastermindTask = {
  id: 'task-budget',
  workstream: 'budget',
  title: 'Budget',
  instructions: 'Split funds.',
};

const sampleArtifact: Artifact = {
  workstream: 'budget',
  lines: [{ category: 'Venue', amount: 600_000, note: 'Hall' }],
};

function mockFetch(status: number, payload: unknown): FetchFn {
  return vi.fn<FetchFn>().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(payload),
  } as Response);
}

describe('lib/transport', () => {
  it('posts JSON to mastermind, workhorse (with and without previous), and critic', async () => {
    const fetchFn = mockFetch(200, { source: 'ai', ok: true });
    const transport = createHttpTransport(fetchFn);

    await transport.mastermind(sampleInput);
    await transport.workhorse(sampleInput, sampleTask, []);
    await transport.workhorse(sampleInput, sampleTask, [], sampleArtifact);
    await transport.critic(sampleInput, sampleArtifact);

    const calls = (fetchFn as unknown as ReturnType<typeof vi.fn>).mock.calls;
    expect(calls).toHaveLength(4);
    expect(calls[0]?.[0]).toBe('/api/mastermind');
    expect(calls[1]?.[0]).toBe('/api/workhorse');
    expect(calls[2]?.[0]).toBe('/api/workhorse');
    expect(calls[3]?.[0]).toBe('/api/critic');
    const bodyWithoutPrev = JSON.parse((calls[1]?.[1] as { body: string }).body) as Record<
      string,
      unknown
    >;
    const bodyWithPrev = JSON.parse((calls[2]?.[1] as { body: string }).body) as Record<
      string,
      unknown
    >;
    expect('previous' in bodyWithoutPrev).toBe(false);
    expect('previous' in bodyWithPrev).toBe(true);
  });

  it('throws on non-2xx HTTP responses', async () => {
    const transport = createHttpTransport(mockFetch(500, { error: 'fail' }));
    await expect(transport.mastermind(sampleInput)).rejects.toThrow('HTTP 500');
  });

  it('supports an optional baseUrl and strips trailing slashes', async () => {
    const fetchFn = mockFetch(200, { source: 'ai', ok: true });
    const transport = createHttpTransport(fetchFn, 'https://encore-event-crew.vercel.app/');
    await transport.mastermind(sampleInput);
    const calls = (fetchFn as unknown as ReturnType<typeof vi.fn>).mock.calls;
    expect(calls[0]?.[0]).toBe('https://encore-event-crew.vercel.app/api/mastermind');
  });

  it('defaults to global fetch when no fetchFn is passed', () => {
    const transport = createHttpTransport();
    expect(typeof transport.mastermind).toBe('function');
  });
});
