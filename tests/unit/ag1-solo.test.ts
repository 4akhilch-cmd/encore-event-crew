import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSoloHandler } from '../../api/solo';
import {
  buildNaiveSoloPlan,
  compareSoloVsTrio,
  scorePlanArtifacts,
} from '../../src/core/ag1/naive-plan';
import type { EventInput, FinalPlan } from '../../src/core/types';
import { getSchemaProperty } from '../../src/lib/ag1/solo-schemas';
import type { GeminiClient } from '../../src/lib/gemini';
import type { ApiRequest, ApiResponse } from '../../src/lib/http';
import { buildSoloPanel } from '../../src/ui/ag1/tab-solo';
import { installFakeDom } from './ag1-dom-helper';

const INPUT: EventInput = {
  eventType: 'wedding',
  eventDate: '2027-02-22',
  budget: 600_000,
  guests: 150,
  today: '2026-12-16',
};

const TRIO_PLAN: FinalPlan = {
  input: INPUT,
  mastermind: { summary: 'Wedding', tasks: [] },
  schedule: [
    { id: 's1', date: '2026-12-20', title: 'Book venue', phase: 'planning' },
    { id: 's2', date: '2027-01-05', title: 'Lock caterer', phase: 'booking' },
    { id: 's3', date: '2027-01-18', title: 'Send invites', phase: 'booking' },
    { id: 's4', date: '2027-02-01', title: 'Confirm decor', phase: 'booking' },
    { id: 's5', date: '2027-02-18', title: 'Final walkthrough', phase: 'final-week' },
    { id: 's6', date: '2027-02-22', title: 'Wedding day', phase: 'event-day' },
  ],
  budget: [
    { category: 'Venue', amount: 150_000, note: 'Hall' },
    { category: 'Catering', amount: 240_000, note: '150 guests' },
    { category: 'Decor', amount: 150_000, note: 'Stage' },
    { category: 'Contingency', amount: 60_000, note: '10% reserve' },
  ],
  checklist: Array.from({ length: 10 }, (_, i) => ({
    id: `c${String(i + 1)}`,
    text: `Task ${String(i + 1)}`,
    dueDate: '2027-02-01',
  })),
  rounds: { schedule: 0, budget: 0, checklist: 0 },
  repaired: [],
  events: [],
  source: 'fallback',
};

function mockPost(body: unknown): {
  readonly req: ApiRequest;
  readonly res: ApiResponse;
  readonly getJson: () => unknown;
} {
  let raw = '';
  const req: ApiRequest = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
    socket: { remoteAddress: '127.0.0.1' },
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

describe('core/ag1/naive-plan', () => {
  it('scores naive offline plan as failing rules while Encore Trio passes cleanly', () => {
    const naive = buildNaiveSoloPlan(INPUT);
    const soloCard = scorePlanArtifacts(INPUT, naive);
    expect(soloCard.missingEssentials).toContain('Contingency');
    expect(soloCard.budgetDiff).not.toBe(0);
    expect(soloCard.badDateCount).toBeGreaterThan(0);
    expect(soloCard.missingDueDates).toBeGreaterThan(0);

    const cmp = compareSoloVsTrio(INPUT, naive, {
      schedule: TRIO_PLAN.schedule,
      budget: TRIO_PLAN.budget,
      checklist: TRIO_PLAN.checklist,
    });
    expect(cmp.winner).toBe('trio');
    expect(cmp.trio.errorCount).toBe(0);
    expect(cmp.solo.errorCount).toBeGreaterThan(0);

    const tie = compareSoloVsTrio(
      INPUT,
      { schedule: TRIO_PLAN.schedule, budget: TRIO_PLAN.budget, checklist: TRIO_PLAN.checklist },
      { schedule: TRIO_PLAN.schedule, budget: TRIO_PLAN.budget, checklist: TRIO_PLAN.checklist },
    );
    expect(tie.winner).toBe('tie');

    const soloWins = compareSoloVsTrio(
      INPUT,
      { schedule: TRIO_PLAN.schedule, budget: TRIO_PLAN.budget, checklist: TRIO_PLAN.checklist },
      naive,
    );
    expect(soloWins.winner).toBe('solo');
  });
});

describe('api/solo', () => {
  it('returns offline sample when no Gemini key is present', async () => {
    const handler = createSoloHandler({
      getClient: () => null,
      now: () => new Date('2026-12-16T06:00:00Z'),
    });
    const { req, res, getJson } = mockPost({ input: INPUT });
    await handler(req, res);
    expect(res.statusCode).toBe(200);
    const body = getJson() as { source: string; label: string; budget: unknown[] };
    expect(body.source).toBe('fallback');
    expect(body.label).toBe('offline sample');
    expect(body.budget.length).toBeGreaterThan(0);
  });

  it('returns raw Gemini solo plan without repair when client succeeds', async () => {
    const client: GeminiClient = {
      model: 'm',
      embedModel: 'e',
      generateJson: vi.fn().mockResolvedValue({
        schedule: [{ date: '2027-02-22', title: 'Event day', phase: 'event-day' }],
        budget: [{ category: 'Venue', amount: 500_000, note: 'Hall' }],
        checklist: [{ text: 'Book hall', dueDate: '2027-01-10' }],
      }),
      generateGroundedSearch: vi.fn(),
      embedTexts: vi.fn(),
    };
    const handler = createSoloHandler({
      getClient: () => client,
      now: () => new Date('2026-12-16T06:00:00Z'),
    });
    const { req, res, getJson } = mockPost({
      input: { ...INPUT, city: 'Hyderabad', venue: 'outdoor', notes: 'Live band' },
    });
    await handler(req, res);
    expect(res.statusCode).toBe(200);
    const body = getJson() as { source: string; label: string };
    expect(body.source).toBe('ai');
    expect(body.label).toBe('ai');
  });

  it('rejects bad input with 400 and falls back to offline sample on Gemini error', async () => {
    const failingClient: GeminiClient = {
      model: 'm',
      embedModel: 'e',
      generateJson: vi.fn().mockRejectedValue(new Error('Gemini down')),
      generateGroundedSearch: vi.fn(),
      embedTexts: vi.fn(),
    };
    const handler = createSoloHandler({
      getClient: () => failingClient,
      now: () => new Date('2026-12-16T06:00:00Z'),
    });
    const bad = mockPost({ input: { eventType: 'invalid' } });
    await handler(bad.req, bad.res);
    expect(bad.res.statusCode).toBe(400);

    const errRes = mockPost({ input: INPUT });
    await handler(errRes.req, errRes.res);
    expect(errRes.res.statusCode).toBe(200);
    const body = errRes.getJson() as { source: string; label: string };
    expect(body.source).toBe('fallback');
    expect(body.label).toBe('offline sample');

    expect(getSchemaProperty({ type: 'OBJECT' as never }, 'items')).toEqual({ type: 'ARRAY' });
  });
});

describe('ui/ag1/tab-solo', () => {
  let restoreDom: (() => void) | null = null;

  afterEach(() => {
    restoreDom?.();
    restoreDom = null;
    vi.restoreAllMocks();
  });

  it('runs solo comparison on click and renders split scorecard + winner banner', async () => {
    restoreDom = installFakeDom();
    const naive = buildNaiveSoloPlan(INPUT);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ source: 'fallback', label: 'offline sample', ...naive }),
    } as Response);
    const panel = buildSoloPanel(TRIO_PLAN);
    const btn = panel.querySelector<HTMLButtonElement>('.ag1-solo-run');
    if (!btn) throw new Error('Missing solo run button');
    btn.click();
    await vi.waitFor(() => {
      expect(panel.textContent).toContain('ENCORE TRIO WINS');
    });
    expect(panel.textContent).toContain('SOLO AI');
    expect(panel.textContent).toContain('offline sample');
  });
});
